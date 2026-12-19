// Debug panel (lil-gui), loaded lazily only in dev or with ?debug.
import GUI from "lil-gui";
import { DISCIPLINES, SKI, SLEDS, type DisciplineId } from "../data/disciplines";
import { isSled } from "./run";
import type { Session } from "./session";

/** Returns a callback that rebuilds the sliders after a discipline change. */
export function openDebugPanel(ses: Session, restart: () => void, setDiscipline: (d: DisciplineId) => void): () => void {
  let gui: GUI | null = null;
  const build = () => {
    const open = gui ? !gui._closed : false;
    gui?.destroy();
    const d = ses.discipline;
    const sled = isSled(d);
    const ref = (sled ? SLEDS[d] : SKI) as unknown as Record<string, unknown>;
    const live = (sled ? ses.sledParams[d] : ses.skiParams) as unknown as Record<string, unknown>;
    gui = new GUI({ title: `${d} · fyzika (kap. ${sled ? "8.3" : "6.2"})` });
    const state = { discipline: d, mode: ses.mode };
    gui.add(state, "discipline", [...DISCIPLINES]).onChange((x: DisciplineId) => setDiscipline(x));
    gui.add(state, "mode", ["manual", "assisted"]).onChange((m: "manual" | "assisted") => {
      ses.mode = m;
      restart();
    });
    const sliders = (target: Record<string, unknown>, src: Record<string, unknown>, to: GUI) => {
      for (const [key, v] of Object.entries(src)) {
        if (typeof v !== "number" || key === "aeroDir") continue;
        const span = v !== 0 ? Math.abs(v) * 2 : 1;
        to.add(target as Record<string, number>, key, 0, span, span / 200).listen();
      }
    };
    sliders(live, ref, gui);
    if (sled) {
      // the start block is frozen data, edit a copy
      live.start = { ...(live.start as object) };
      sliders(live.start as Record<string, unknown>, ref.start as Record<string, unknown>, gui.addFolder("start"));
    }
    const actions = {
      copy: () => void navigator.clipboard?.writeText(JSON.stringify(live, null, 1)),
      reset: () => {
        Object.assign(live, ref);
        restart();
        build();
      },
    };
    gui.add(actions, "copy");
    gui.add(actions, "reset");
    if (!open) gui.close();
  };
  build();
  return build;
}
