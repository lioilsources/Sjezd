// Local personal records per discipline and mode (localStorage always inside try/catch).
import type { DisciplineId } from "../data/disciplines";
import type { Mode } from "./session";

export interface Record_ {
  timeMs: number;
  splits: number[];
  date: string;
}

const KEY = "sjezd.pb";

function load(): Record<string, Record_> {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Record<string, Record_>;
  } catch {
    /* storage unavailable */
  }
  return {};
}

export function getRecord(d: DisciplineId, m: Mode): Record_ | null {
  return load()[`${d}.${m}`] ?? null;
}

/** Saves the run if it beats the record. Returns the previous record (null if none) and whether this is a new one. */
export function submitRecord(d: DisciplineId, m: Mode, timeMs: number, splits: number[]): { prev: Record_ | null; isNew: boolean } {
  const all = load();
  const k = `${d}.${m}`;
  const prev = all[k] ?? null;
  const isNew = !prev || timeMs < prev.timeMs;
  if (isNew) {
    all[k] = { timeMs, splits, date: new Date().toISOString().slice(0, 10) };
    try {
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch {
      /* storage unavailable */
    }
  }
  return { prev, isNew };
}

/** Record of the personal-best run, kept apart from the times list (plan ch. 15.2). */
const replayKey = (d: DisciplineId, m: Mode) => `sjezd.replay.${d}.${m}`;

export function getReplay(d: DisciplineId, m: Mode): string | null {
  try {
    return localStorage.getItem(replayKey(d, m));
  } catch {
    return null;
  }
}

export function saveReplay(d: DisciplineId, m: Mode, replay: string): void {
  try {
    localStorage.setItem(replayKey(d, m), replay);
  } catch {
    /* storage unavailable or full */
  }
}
