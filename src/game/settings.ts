// Persistent settings (localStorage always inside try/catch).
import { DISCIPLINES, type DisciplineId } from "../data/disciplines";
import type { ControlMode } from "../input/com";
import type { Sensitivity } from "../input/gyro";

export interface Settings {
  control: ControlMode | null;
  sensitivity: Sensitivity;
  calm: boolean;
  discipline: DisciplineId;
}

const KEY = "sjezd.settings";
const DEFAULTS: Settings = { control: null, sensitivity: "mid", calm: false, discipline: "sjezd" };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s: Settings = { ...DEFAULTS, ...JSON.parse(raw) };
      if (!DISCIPLINES.includes(s.discipline)) s.discipline = DEFAULTS.discipline;
      return s;
    }
  } catch {
    /* storage unavailable */
  }
  return { ...DEFAULTS };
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
