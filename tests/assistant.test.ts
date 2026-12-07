import { describe, it, expect } from "vitest";
import type OpenAI from "openai";
import { buildProposal, checkAdd, mergePreferences, recheckOps, searchActivities, searchWithExplanation, type ProposeArgs } from "@/lib/assistant/core";
import { historyToMessages, runAssistantTurn, type TurnDeps } from "@/lib/assistant/chat";
import { TOOLS } from "@/lib/assistant/tools";
import { resolveOpenAIEnv } from "@/lib/ai/openaiEnv";
import { candidate, input, prefs, fixed, block } from "./helpers";

const W1 = { startDate: "2027-06-14", endDate: "2027-06-18" };
const W2 = { startDate: "2027-06-21", endDate: "2027-06-25" };
const noSearch = { categories: null, from: null, to: null, max_price_isk: null, text: null, limit: null };
const propose = (over: Partial<ProposeArgs>): ProposeArgs => ({ summary: "test", preference_changes: null, add: [], remove_session_ids: [], fill_open_weeks: null, ...over });
const prefChange = (over: Record<string, unknown>) => ({
  interests: null, avoid: null, home_area: null, care_start: null, care_end: null, budget_isk: null,
  max_travel_minutes: null, intensity: null, max_weeks_same_category: null, summer_start: null, summer_end: null, ...over,
});

describe("assistant – search returns only real sessions that fit", () => {
  const football = candidate({ sessionId: 1, ...W1, category: "football", priceIsk: 20000 });
  const arts = candidate({ sessionId: 2, ...W2, category: "arts", priceIsk: 9000 });
  const tooYoung = candidate({ sessionId: 3, ...W2, category: "arts", eligibility: { ageMin: 13, ageMax: 15, birthYearMin: null, birthYearMax: null, gradeMin: null, gradeMax: null } });
  const base = input({ candidates: [football, arts, tooYoung], preferences: prefs({ interests: ["arts"] }) });

  it("filters by age and puts interest matches first", () => {
    const ids = searchActivities(base, noSearch).map((c) => c.sessionId);
    expect(ids).toEqual([2, 1]);
  });

  it("filters by category, price and dates", () => {
    expect(searchActivities(base, { ...noSearch, categories: ["football"] }).map((c) => c.sessionId)).toEqual([1]);
    expect(searchActivities(base, { ...noSearch, max_price_isk: 10000 }).map((c) => c.sessionId)).toEqual([2]);
    expect(searchActivities(base, { ...noSearch, from: "2027-06-21" }).map((c) => c.sessionId)).toEqual([2]);
  });

  it("treats unconfirmed suggestions as swappable and says which one a result would replace", () => {
    const suggestion = fixed({ sessionId: 9, key: "session:9", ...W1, startTime: "09:00", endTime: "16:00", title: "Football camp", locked: false, personalStatus: "planned" });
    const r = searchActivities(input({ ...base, fixed: [suggestion] }), noSearch);
    expect(r.find((c) => c.sessionId === 1)?.replaces).toEqual([{ sessionId: 9, title: "Football camp" }]);
    expect(r.find((c) => c.sessionId === 2)?.replaces).toBeUndefined();
  });

  it("when a category has nothing that fits, says why and still offers the activities that do fit", () => {
    const r = searchWithExplanation(base, { ...noSearch, categories: ["day_camp"] });
    expect(r.cards.map((c) => c.sessionId)).toEqual([2, 1]);
    expect(r.note).toMatch(/General day camp/);
    expect(r.note).toMatch(/OTHER activities/);
  });

  it("leaves out sessions that clash with the calendar or a period away", () => {
    const busy = input({ ...base, fixed: [fixed({ ...W1, startTime: "09:00", endTime: "16:00" })], blocks: [block({ ...W2 })] });
    expect(searchActivities(busy, noSearch)).toEqual([]);
  });
});

describe("assistant – adding a session", () => {
  it("rejects ids that are not in the database (no invented activities)", () => {
    const r = checkAdd(input({ candidates: [candidate({ sessionId: 1 })] }), 999, null);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/not a summer 2027 activity/);
  });

  it("never replaces a confirmed registration", () => {
    const inp = input({ candidates: [candidate({ sessionId: 5, ...W1 })], fixed: [fixed({ sessionId: 1, key: "session:1", locked: true, personalStatus: "registered" })] });
    const r = checkAdd(inp, 5, 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/confirmed registration/);
  });

  it("explains an age mismatch with the planner's own rule", () => {
    const old = candidate({ sessionId: 7, eligibility: { ageMin: 14, ageMax: 16, birthYearMin: null, birthYearMax: null, gradeMin: null, gradeMax: null } });
    const r = checkAdd(input({ candidates: [old] }), 7, null);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/Not eligible/);
  });

  it("can swap a suggestion for another session in the same week", () => {
    const inp = input({
      candidates: [candidate({ sessionId: 8, ...W1, category: "arts" })],
      fixed: [fixed({ sessionId: 1, key: "session:1", ...W1, startTime: "09:00", endTime: "16:00", locked: false, personalStatus: "planned" })],
    });
    expect(checkAdd(inp, 8, null).ok).toBe(false); // clash
    expect(checkAdd(inp, 8, 1).ok).toBe(true); // replace
  });
});

describe("assistant – proposals", () => {
  it("validates preferences, keeps the season and summarises the change", () => {
    const m = mergePreferences(prefs({ interests: ["football"] }), prefChange({ interests: ["sailing", "nature"], care_end: "15:00" }), 2027);
    expect(m.ok).toBe(true);
    if (m.ok) {
      expect(m.prefs.interests).toEqual(["sailing", "nature"]);
      expect(m.summary.join(" ")).toMatch(/was: Football/);
    }
    expect(mergePreferences(prefs(), prefChange({ summer_start: "2026-06-01" }), 2027).ok).toBe(false);
    expect(mergePreferences(prefs(), prefChange({ care_start: "17:00" }), 2027).ok).toBe(false);
  });

  it("applies preference changes before adds, and reports rejected items", () => {
    const sail = candidate({ sessionId: 11, ...W1, category: "sailing" });
    const foot = candidate({ sessionId: 12, ...W2, category: "football" });
    const p = buildProposal(
      input({ candidates: [sail, foot] }),
      propose({ preference_changes: prefChange({ avoid: ["football"] }), add: [{ session_id: 11, replace_session_id: null, reason: null }, { session_id: 12, replace_session_id: null, reason: null }] }),
      "p1",
    );
    expect(p.ops.map((o) => o.kind)).toEqual(["preferences", "add"]);
    expect(p.rejected.join(" ")).toMatch(/avoid/);
  });

  it("refuses to remove a confirmed registration but removes suggestions", () => {
    const inp = input({
      fixed: [
        fixed({ sessionId: 1, key: "session:1", locked: true, personalStatus: "registered" }),
        fixed({ sessionId: 2, key: "session:2", ...W2, locked: false, personalStatus: "planned" }),
      ],
    });
    const p = buildProposal(inp, propose({ remove_session_ids: [1, 2] }), "p2");
    expect(p.ops).toEqual([expect.objectContaining({ kind: "remove", sessionId: 2 })]);
    expect(p.rejected[0]).toMatch(/confirmed registration/);
  });

  it("fills open weeks with the existing optimiser, as explicit adds", () => {
    const a = candidate({ sessionId: 21, ...W1, category: "arts" });
    const b = candidate({ sessionId: 22, ...W2, category: "music" });
    const p = buildProposal(input({ candidates: [a, b] }), propose({ fill_open_weeks: { strategy: "balanced", replace_existing_suggestions: false } }), "p3");
    expect(p.ops.filter((o) => o.kind === "add").map((o) => o.sessionId).sort()).toEqual([21, 22]);
  });

  it("rebuild keeps a suggestion the optimiser picks again (no net change for it)", () => {
    const a = candidate({ sessionId: 31, ...W1, category: "arts" });
    const inp = input({ candidates: [a], fixed: [fixed({ sessionId: 31, key: "session:31", ...W1, startTime: "09:00", endTime: "16:00", category: "arts", locked: false, personalStatus: "planned" })] });
    const p = buildProposal(inp, propose({ fill_open_weeks: { strategy: "balanced", replace_existing_suggestions: true } }), "p4");
    expect(p.ops.some((o) => (o.kind === "add" || o.kind === "remove") && o.sessionId === 31)).toBe(false);
  });

  it("removes time away, and the freed week can be filled in the same proposal", () => {
    const camp = candidate({ sessionId: 81, ...W2, category: "arts" });
    const inp = input({ candidates: [camp], blocks: [block({ id: 5, ...W2 })] });
    expect(checkAdd(inp, 81, null).ok).toBe(false); // blocked by the vacation
    const p = buildProposal(inp, propose({ remove_block_ids: [5], add: [{ session_id: 81, replace_session_id: null, reason: null }] }), "b1");
    expect(p.ops.map((o) => o.kind)).toEqual(["remove_block", "add"]);
    expect(recheckOps(inp, p.ops).ok).toBe(true);
    expect(recheckOps(input({ candidates: [camp] }), p.ops).ok).toBe(false); // vacation already gone → stale
  });

  it("adding time away proposes removing suggestions on those days, keeps confirmed ones with a warning", () => {
    const sugg = fixed({ sessionId: 2, key: "session:2", ...W2, title: "Art camp", locked: false, personalStatus: "planned" });
    const conf = fixed({ sessionId: 3, key: "session:3", ...W2, startTime: "13:00", endTime: "15:00", title: "Swim", locked: true, personalStatus: "registered" });
    const p = buildProposal(input({ fixed: [sugg, conf] }), propose({ add_blocks: [{ title: "Trip", kind: "travel", start_date: "2027-06-21", end_date: "2027-06-25" }] }), "b2");
    expect(p.ops.map((o) => o.kind)).toEqual(["add_block", "remove"]);
    expect(p.warnings.join(" ")).toMatch(/"Swim".*confirmed/);
    expect(buildProposal(input(), propose({ add_blocks: [{ title: "x", kind: "travel", start_date: "2026-06-21", end_date: "2026-06-25" }] }), "b3").rejected[0]).toMatch(/summer 2027/);
  });

  it("re-checks at approval time: a suggestion confirmed in the meantime can't be removed", () => {
    const planned = fixed({ sessionId: 2, key: "session:2", ...W2, locked: false, personalStatus: "planned" });
    const p = buildProposal(input({ fixed: [planned] }), propose({ remove_session_ids: [2] }), "p5");
    expect(recheckOps(input({ fixed: [planned] }), p.ops).ok).toBe(true);
    const nowConfirmed = { ...planned, locked: true, personalStatus: "registered" as const };
    expect(recheckOps(input({ fixed: [nowConfirmed] }), p.ops).ok).toBe(false);
  });
});

describe("assistant – conversation loop (fake model)", () => {
  type Completion = OpenAI.Chat.Completions.ChatCompletion;
  const reply = (message: Partial<OpenAI.Chat.Completions.ChatCompletionMessage>): Completion =>
    ({ id: "x", object: "chat.completion", created: 0, model: "fake", choices: [{ index: 0, finish_reason: "stop", logprobs: null, message: { role: "assistant", content: null, refusal: null, ...message } }] }) as Completion;
  const call = (name: string, args: unknown, id = name) => ({ id, type: "function" as const, function: { name, arguments: JSON.stringify(args) } });

  it("searches, proposes, and returns a proposal that is NOT applied", async () => {
    const sail = candidate({ sessionId: 41, ...W1, category: "sailing", courseName: "Siglingar" });
    const script = [
      reply({ tool_calls: [call("search_activities", { ...noSearch, categories: ["sailing"] })] }),
      reply({ tool_calls: [call("propose_changes", propose({ summary: "Add sailing", add: [{ session_id: 41, replace_session_id: null, reason: "Loves water" }] }))] }),
      reply({ content: "I found Siglingar and proposed adding it. Approve or reject below." }),
    ];
    const seen: { tools: unknown }[] = [];
    const deps: TurnDeps = {
      input: input({ candidates: [sail] }),
      system: "sys",
      maxToolRounds: 4,
      newId: () => "prop-1",
      sessionDetails: async () => null,
      complete: async (p) => {
        seen.push({ tools: p.tools });
        return script.shift()!;
      },
    };
    const r = await runAssistantTurn(deps, [{ role: "user", content: "She loves the sea" }]);
    expect(r.toolCalls).toEqual(["search_activities", "propose_changes"]);
    expect(r.proposal?.ops).toEqual([expect.objectContaining({ kind: "add", sessionId: 41 })]);
    expect(r.activities).toEqual([]); // the proposed one is shown in the proposal, not twice
    expect(seen[0].tools).toBe(TOOLS);
  });

  it("rejects a session id the model never saw (no guessed ids), accepts ids from earlier turns", async () => {
    const a = candidate({ sessionId: 51, ...W1, category: "arts", courseName: "A" });
    const b = candidate({ sessionId: 52, ...W2, category: "arts", courseName: "B" });
    const mk = (): TurnDeps => {
      const script = [reply({ tool_calls: [call("propose_changes", propose({ add: [{ session_id: 51, replace_session_id: null, reason: null }, { session_id: 52, replace_session_id: null, reason: null }] }))] }), reply({ content: "ok" })];
      return { input: input({ candidates: [a, b] }), system: "s", maxToolRounds: 3, newId: () => "p", sessionDetails: async () => null, complete: async () => script.shift()! };
    };
    const card = searchActivities(input({ candidates: [a, b] }), noSearch).find((c) => c.sessionId === 51)!;
    const r = await runAssistantTurn(mk(), [
      { role: "user", content: "x" },
      { role: "assistant", content: "Here is A", activities: [card] },
      { role: "user", content: "add both" },
    ]);
    expect(r.proposal?.ops.map((o) => (o.kind === "add" ? o.sessionId : null))).toEqual([51]);
    expect(r.proposal?.rejected.join(" ")).toMatch(/Session 52 was not returned by a search/);
  });

  it("combines several propose_changes calls in one turn (adds are not lost)", async () => {
    const a = candidate({ sessionId: 71, ...W1, category: "nature", courseName: "Útilíf" });
    const script = [
      reply({ tool_calls: [call("search_activities", noSearch)] }),
      reply({ tool_calls: [call("propose_changes", propose({ add: [{ session_id: 71, replace_session_id: null, reason: null }] }), "p1")] }),
      reply({ tool_calls: [call("propose_changes", propose({ preference_changes: prefChange({ interests: ["nature"] }) }), "p2")] }),
      reply({ content: "Proposed Útilíf and your preferences." }),
    ];
    const r = await runAssistantTurn(
      { input: input({ candidates: [a] }), system: "s", maxToolRounds: 5, newId: () => "id", sessionDetails: async () => null, complete: async () => script.shift()! },
      [{ role: "user", content: "x" }],
    );
    expect(r.proposal?.ops.map((o) => o.kind)).toEqual(["preferences", "add"]);
  });

  it("keeps the ids of shown activities in the history sent to the model", () => {
    const card = searchActivities(input({ candidates: [candidate({ sessionId: 61, courseName: "Siglingar" })] }), noSearch)[0];
    const msgs = historyToMessages([{ role: "assistant", content: "Try this", activities: [card] }]);
    expect(String(msgs[0].content)).toMatch(/session 61 = "Siglingar"/);
  });

  it("stops calling tools after the round limit and forces a text answer", async () => {
    const seen: unknown[] = [];
    const deps: TurnDeps = {
      input: input(),
      system: "sys",
      maxToolRounds: 2,
      newId: () => "p",
      sessionDetails: async () => null,
      complete: async (p) => {
        seen.push(p.tools);
        return p.tools ? reply({ tool_calls: [call("search_activities", noSearch, `c${seen.length}`)] }) : reply({ content: "Here is what I found." });
      },
    };
    const r = await runAssistantTurn(deps, [{ role: "user", content: "anything" }]);
    expect(seen).toEqual([TOOLS, TOOLS, null]);
    expect(r.reply).toBe("Here is what I found.");
  });

  it("never sends content: null (the Columbia gateway returns an empty body for it)", async () => {
    const sent: OpenAI.Chat.Completions.ChatCompletionMessageParam[][] = [];
    let n = 0;
    const deps: TurnDeps = {
      input: input(),
      system: "sys",
      maxToolRounds: 3,
      newId: () => "p",
      sessionDetails: async () => null,
      complete: async (p) => {
        sent.push(structuredClone(p.messages));
        return n++ === 0 ? reply({ content: null, tool_calls: [call("search_activities", noSearch)] }) : reply({ content: "Done." });
      },
    };
    await runAssistantTurn(deps, [{ role: "user", content: "x" }]);
    expect(sent[1].every((m) => m.content !== null)).toBe(true);
  });

  it("tells the model whether earlier proposals were approved or rejected", () => {
    const msgs = historyToMessages([
      { role: "user", content: "hi" },
      { role: "assistant", content: "Proposed.", proposal: { id: "1", summary: "Add golf", ops: [{ kind: "remove", sessionId: 1, title: "x", startDate: "2027-06-14", endDate: "2027-06-18" }], rejected: [], warnings: [] }, proposalState: "rejected" },
    ]);
    expect(String(msgs[1].content)).toMatch(/Add golf".*REJECTED/);
  });
});

describe("assistant – OpenAI settings", () => {
  it(".env.local wins over a machine-wide key; empty values count as unset", () => {
    expect(resolveOpenAIEnv({ OPENAI_API_KEY: "project" }, { OPENAI_API_KEY: "machine" }).apiKey).toBe("project");
    expect(resolveOpenAIEnv({ OPENAI_API_KEY: "" }, { OPENAI_API_KEY: "machine" }).apiKey).toBe("machine");
    expect(resolveOpenAIEnv({}, {}).model).toBeNull();
  });

  it("all tool schemas are strict and list every property as required (OpenAI strict mode)", () => {
    const check = (s: Record<string, unknown>) => {
      if (s.type === "object") {
        expect(s.additionalProperties).toBe(false);
        expect(Object.keys(s.properties as object).sort()).toEqual([...(s.required as string[])].sort());
        Object.values(s.properties as Record<string, Record<string, unknown>>).forEach(check);
      }
      if (s.anyOf) (s.anyOf as Record<string, unknown>[]).forEach(check);
      if (s.items) check(s.items as Record<string, unknown>);
    };
    for (const t of TOOLS) {
      if (t.type !== "function") continue;
      expect(t.function.strict).toBe(true);
      check(t.function.parameters as Record<string, unknown>);
    }
  });
});
