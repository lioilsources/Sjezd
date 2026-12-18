import cs from "./cs.json";
import en from "./en.json";

export type Key = keyof typeof cs;
const tables: Record<string, Record<Key, string>> = { cs, en };

function pick(): string {
  try {
    const q = new URLSearchParams(location.search).get("lang");
    if (q && tables[q]) return q;
    const saved = localStorage.getItem("sjezd.lang");
    if (saved && tables[saved]) return saved;
  } catch {
    /* storage unavailable */
  }
  return navigator.language.toLowerCase().startsWith("cs") ? "cs" : "en";
}

export const lang = pick();
export function t(key: Key): string {
  return tables[lang][key] ?? key;
}
