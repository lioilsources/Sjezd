// Debug panel (lil-gui), loaded lazily only in dev or with ?debug.
import GUI from "lil-gui";
import type { Session } from "./session";
import { SKI } from "../data/disciplines";

export function openDebugPanel(ses: Session, restart: () => void): void {
  const gui = new GUI({ title: "sjezd · fyzika (kap. 6.2)" });
  const p = ses.params as unknown as Record<string, number>;
  for (const key of Object.keys(SKI)) {
    const v = (SKI as unknown as Record<string, number>)[key];
    const span = Math.abs(v) > 0 ? Math.abs(v) * 2 : 1;
    gui.add(p, key, 0, span, span / 200).listen();
  }
  const actions = {
    mode: ses.mode,
    reset: () => {
      Object.assign(ses.params, SKI);
      restart();
    },
    copy: () => {
      void navigator.clipboard?.writeText(JSON.stringify(ses.params, null, 1));
    },
  };
  gui.add(actions, "mode", ["manual", "assisted"]).onChange((m: "manual" | "assisted") => {
    ses.mode = m;
    restart();
  });
  gui.add(actions, "copy");
  gui.add(actions, "reset");
  gui.close();
}
