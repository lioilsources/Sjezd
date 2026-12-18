// Golden comparison with the tolerances of plan ch. 16.1.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runSkiScenario, SKI_SCENARIOS } from "../src/sim/scenarios";
import type { CrashKind, RunResult } from "../src/sim/types";

interface GoldenJump { s: number; length: number; air: number; v_imp: number; pre: number }
interface GoldenRun {
  finished: boolean;
  crash: string | null;
  time: number;
  splits?: number[];
  vmax: number;
  gmax: number;
  missed?: number;
  jumps?: GoldenJump[];
}

export const TOL = { time: 0.02, split: 0.02, kmh: 0.3, g: 0.03, jump: 0.5, crashS: 5 };

export function loadGolden(): Record<string, GoldenRun> {
  const path = fileURLToPath(new URL("../plans/ref/sjezd_golden.json", import.meta.url));
  return JSON.parse(readFileSync(path, "utf8"));
}

export function parseCrash(c: string): { kind: CrashKind; s: number } {
  const s = Number(/s=(-?[\d.]+)/.exec(c)?.[1] ?? NaN);
  if (c.startsWith("sit")) return { kind: "net", s };
  if (c.startsWith("dopad")) return { kind: "landing", s };
  if (c.startsWith("prevraceni")) return { kind: "flip", s };
  if (c.startsWith("naraz vnitrni")) return { kind: "innerCrash", s };
  if (c.startsWith("naraz")) return { kind: "crash", s };
  if (c.startsWith("pad ze steny")) return { kind: "wallFall", s };
  throw new Error(`unknown crash ${c}`);
}

export function compare(g: GoldenRun, r: RunResult): string[] {
  const e: string[] = [];
  const near = (what: string, a: number, b: number, tol: number) => {
    if (!(Math.abs(a - b) <= tol + 1e-9)) e.push(`${what}: ts ${a.toFixed(3)} vs ref ${b} (tol ${tol})`);
  };
  if (r.finished !== g.finished) e.push(`finished: ts ${r.finished} vs ref ${g.finished}`);
  if (g.crash) {
    const gc = parseCrash(g.crash);
    if (!r.crash) e.push(`crash: ts none vs ref ${g.crash}`);
    else {
      if (r.crash.kind !== gc.kind) e.push(`crash kind: ts ${r.crash.kind} vs ref ${gc.kind}`);
      if (Number.isFinite(gc.s)) near("crash s", r.crash.s, gc.s, TOL.crashS);
    }
  } else if (r.crash) e.push(`crash: ts ${r.crash.kind} at s=${r.crash.s.toFixed(0)} vs ref none`);
  if (g.finished) near("time", r.time, g.time, TOL.time);
  const gs = g.splits ?? [];
  if (gs.length !== r.splits.length) e.push(`splits count: ts ${r.splits.length} vs ref ${gs.length}`);
  else gs.forEach((x, i) => near(`split ${i + 1}`, r.splits[i], x, TOL.split));
  near("vmax", r.vmax, g.vmax, TOL.kmh);
  near("gmax", r.gmax, g.gmax, TOL.g);
  if (g.missed !== undefined && g.missed !== r.missed) e.push(`missed: ts ${r.missed} vs ref ${g.missed}`);
  if (g.jumps) {
    if (g.jumps.length !== r.jumps.length) e.push(`jumps: ts ${r.jumps.length} vs ref ${g.jumps.length}`);
    else g.jumps.forEach((j, i) => near(`jump ${i + 1} length`, r.jumps[i].length, j.length, TOL.jump));
  }
  return e;
}

export function summary(r: RunResult): string {
  const c = r.crash ? ` crash ${r.crash.kind} s=${r.crash.s.toFixed(0)}` : "";
  const j = r.jumps.length ? ` jumps ${r.jumps.map((x) => x.length.toFixed(1)).join("/")} m` : "";
  return `${r.finished ? r.time.toFixed(3) + " s" : "DNF"} vmax ${r.vmax.toFixed(1)} G ${r.gmax.toFixed(2)}${j}${c}`;
}

export function compareAll(prefix = "sjezd") {
  const golden = loadGolden();
  return SKI_SCENARIOS.filter((sc) => sc.name.startsWith(prefix)).map((sc) => {
    const { result } = runSkiScenario(sc);
    return { name: sc.name, errors: compare(golden[sc.name], result), summary: summary(result), result };
  });
}
