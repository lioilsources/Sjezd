// Persistent settings (localStorage always inside try/catch).
import { DISCIPLINES, type DisciplineId } from "../data/disciplines";
import type { ControlMode } from "../input/com";
import type { Sensitivity } from "../input/gyro";

export interface Settings {
  control: ControlMode | null;
  sensitivity: Sensitivity;
  calm: boolean;
  discipline: DisciplineId;
  mode: "manual" | "assisted";
  sound: boolean;
  /** Ghost: the personal record replayed, or the Coach (plan ch. 15.2). */
  ghost: "pb" | "coach";
  /** Leaderboard nickname (Q10: default "Host-1234"). */
  nick: string;
}

const KEY = "sjezd.settings";
const DEFAULTS: Settings = { control: null, sensitivity: "mid", calm: false, discipline: "sjezd", mode: "assisted", sound: true, ghost: "pb", nick: "" };

function guestNick(): string {
  return `Host-${String(Math.floor(1000 + Math.random() * 9000))}`;
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s: Settings = { ...DEFAULTS, ...JSON.parse(raw) };
      if (!DISCIPLINES.includes(s.discipline)) s.discipline = DEFAULTS.discipline;
      if (s.mode !== "manual" && s.mode !== "assisted") s.mode = DEFAULTS.mode;
      if (s.ghost !== "pb" && s.ghost !== "coach") s.ghost = DEFAULTS.ghost;
      if (!s.nick) s.nick = guestNick();
      return s;
    }
  } catch {
    /* storage unavailable */
  }
  return { ...DEFAULTS, nick: guestNick() };
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

export function isTouchDevice(): boolean {
  return typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
}
