/** Buttons held during one simulation step. */
export interface Buttons {
  action: boolean;
  tapL: boolean;
  tapR: boolean;
}

/** One input sample fed to step(). cx: left -1 .. right +1, cy: back -1 .. forward +1. */
export interface InputFrame {
  cx: number;
  cy: number;
  buttons: Buttons;
}

export type Com = { cx: number; cy: number };

export const NO_BUTTONS: Buttons = Object.freeze({ action: false, tapL: false, tapR: false });

export function input(cx: number, cy: number, action = false): InputFrame {
  return { cx, cy, buttons: { action, tapL: false, tapR: false } };
}

export type CrashKind = "net" | "landing" | "flip" | "crash" | "innerCrash" | "wallFall";

export interface Crash {
  kind: CrashKind;
  s: number;
  u: number;
  /** Impact speed for landing / wall crashes [m/s]. */
  v: number;
}

export interface Jump {
  s: number;
  length: number;
  air: number;
  vImp: number;
  pre: number;
}

/** Summary of one run, comparable with golden values. Speeds in km/h. */
export interface RunResult {
  finished: boolean;
  crash: Crash | null;
  /** Time in whole steps [s] (golden comparison). */
  time: number;
  /** Finish time interpolated inside the last step [s] (plan ch. 9.1). */
  timeExact: number;
  splits: number[];
  vmax: number;
  vFin: number;
  gmax: number;
  missed: number;
  jumps: Jump[];
  /** Wall touches (trough only). */
  hits?: number;
  lipHits?: number;
  /** Highest wall angle [deg] and speed at the clock start [km/h] (trough only). */
  betaMax?: number;
  vClock?: number;
  steps: number;
}
