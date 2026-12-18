// Persistent settings (localStorage always inside try/catch).
import type { ControlMode } from "../input/com";
import type { Sensitivity } from "../input/gyro";

export interface Settings {
  control: ControlMode | null;
  sensitivity: Sensitivity;
  calm: boolean;
}

const KEY = "sjezd.settings";
const DEFAULTS: Settings = { control: null, sensitivity: "mid", calm: false };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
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
