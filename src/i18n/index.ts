/**
 * Minimal message catalogue (LOC-4). The UI is English-only for now; shared UI strings live here
 * so an Icelandic catalogue can be added by filling `is` and choosing the locale per request.
 * Course and provider names are data and are never translated here. LOC-3
 */
import en from "./messages/en.json";
import is from "./messages/is.json";

export type Locale = "en" | "is";
type Messages = typeof en;
export type MessageKey = keyof Messages;

const catalogues: Record<Locale, Partial<Messages>> = { en, is };

export const DEFAULT_LOCALE: Locale = "en";

export function t(key: MessageKey, vars?: Record<string, string | number>, locale: Locale = DEFAULT_LOCALE): string {
  let s = catalogues[locale][key] ?? en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
