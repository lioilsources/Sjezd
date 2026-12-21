// Race rules on top of the physics (plan ch. 9.1, 9.3): gate penalties, DNF, the official time.
import type { RunResult } from "./types";

/** Assisted mode: every missed downhill gate adds this many seconds. In Manual a missed gate is a DNF. */
export const GATE_PENALTY = 1.5;

export type RaceStatus = "finish" | "crash" | "dnf";

export interface Official {
  status: RaceStatus;
  /** Official time in milliseconds, penalties included (finish only). */
  timeMs: number;
  penalty: number;
  /** Where the run ended for crash / dnf [m]. */
  s: number;
}

export function official(r: RunResult, ski: boolean, assisted: boolean, dnfS: number | null, sEnd: number): Official {
  if (r.crash) return { status: "crash", timeMs: 0, penalty: 0, s: r.crash.s };
  if (dnfS !== null || !r.finished) return { status: "dnf", timeMs: 0, penalty: 0, s: dnfS ?? sEnd };
  const penalty = ski && assisted ? GATE_PENALTY * r.missed : 0;
  return { status: "finish", timeMs: Math.round((r.timeExact + penalty) * 1000), penalty, s: sEnd };
}
