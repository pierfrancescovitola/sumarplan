import type { SourceAdapter } from "./types";
import { reykjavikAdapter } from "./adapters/reykjavik";
import { providerPagesAdapter } from "./adapters/providerPages";
import { ablerAdapter } from "./adapters/abler";
import { curatedAdapter } from "./adapters/curated";

/** Adding a source = writing an adapter and registering it here. ING-5 */
export const ADAPTERS: Record<string, SourceAdapter> = {
  [reykjavikAdapter.key]: reykjavikAdapter,
  [providerPagesAdapter.key]: providerPagesAdapter,
  [ablerAdapter.key]: ablerAdapter,
  [curatedAdapter.key]: curatedAdapter,
};

export function getAdapter(key: string): SourceAdapter | null {
  return ADAPTERS[key] ?? null;
}
