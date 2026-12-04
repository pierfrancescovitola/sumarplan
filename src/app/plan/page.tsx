import type { Metadata } from "next";
import { connection } from "next/server";
import { and, count, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getHousehold } from "@/lib/session";
import { getSeasonMode } from "@/lib/season";
import { AREAS, AREA_KEYS } from "@/lib/domain/areas";
import { defaultSummerWindow } from "@/lib/domain/preferences";
import { schoolMilestones } from "@/lib/domain/schoolCalendars";
import { summerWeeks } from "@/lib/format";
import { PlanWizard } from "@/components/plan/PlanWizard";

export const metadata: Metadata = { title: "Plan your summer" };

export default async function PlanPage() {
  await connection();
  const mode = await getSeasonMode();
  const hh = await getHousehold();
  const db = await getDb();
  const [r] = hh ? await db.select({ n: count() }).from(schema.children).where(and(eq(schema.children.householdId, hh.id), eq(schema.children.season, mode.season))) : [{ n: 0 }];
  return (
    <PlanWizard
      season={mode.season}
      demo={mode.historical}
      addMode={Number(r?.n ?? 0) > 0}
      areas={AREA_KEYS.map((k) => ({ key: k, label: AREAS[k].label, municipality: AREAS[k].municipality }))}
      weeks={summerWeeks(mode.season)}
      defaults={(({ summerStart, summerEnd }) => schoolMilestones(summerStart, summerEnd))(defaultSummerWindow(mode.season))}
    />
  );
}
