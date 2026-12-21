import cs from "./cs.json";
import en from "./en.json";

export type Key = keyof typeof cs;
export type Lang = "cs" | "en";
export const LANGS: readonly Lang[] = ["cs", "en"];
const tables: Record<Lang, Record<Key, string>> = { cs, en };

function pick(): Lang {
  try {
    const q = new URLSearchParams(location.search).get("lang") as Lang | null;
    if (q && tables[q]) return q;
    const saved = localStorage.getItem("sjezd.lang") as Lang | null;
    if (saved && tables[saved]) return saved;
  } catch {
    /* storage unavailable */
  }
  return navigator.language.toLowerCase().startsWith("cs") ? "cs" : "en";
}

export let lang: Lang = pick();

export function setLang(l: Lang): void {
  lang = l;
  try {
    localStorage.setItem("sjezd.lang", l);
  } catch {
    /* storage unavailable */
  }
  if (typeof document !== "undefined") document.documentElement.lang = l;
}

export function t(key: Key): string {
  return tables[lang][key] ?? key;
}
