// Debug HUD: time, speed, G, centre-of-mass dot, flags, jumps and gates (piste), wall touches (trough).
import { t, type Key } from "../i18n";
import { DISCIPLINES } from "../data/disciplines";
import { isSled } from "../game/run";
import type { Session } from "../game/session";
import type { Sensitivity } from "../input/gyro";

/** What the overlay needs to know about controls. */
export interface UiContext {
  touchUi: boolean;
  control: "tilt" | "touch";
  tiltLive: boolean;
  tiltDenied: boolean;
  sensitivity: Sensitivity;
  paused: boolean;
  calm: boolean;
}

const btn = (act: string, label: string, cls = "") => `<button data-act="${act}" class="${cls}">${label}</button>`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
}

export function fmtTime(sec: number, digits = 2): string {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  const ss = s.toFixed(digits).padStart(digits + 3, "0");
  return m > 0 ? `${m}:${ss}` : s.toFixed(digits);
}

export class Hud {
  private root: HTMLElement;
  private time: HTMLElement;
  private speed: HTMLElement;
  private info: HTMLElement;
  private flags: HTMLElement;
  private dot: HTMLElement;
  private ring: HTMLElement;
  private overlay: HTMLElement;
  private progress: HTMLElement;
  private stickBase: HTMLElement;
  private stickKnob: HTMLElement;
  readonly pauseBtn: HTMLButtonElement;
  private splitEl: HTMLElement;
  private splitUntil = 0;
  private shownSplits = 0;
  fps = 0;

  constructor(parent: HTMLElement) {
    this.root = el("div", "hud", parent);
    this.time = el("div", "hud-time", this.root);
    this.splitEl = el("div", "hud-split", this.root);
    this.speed = el("div", "hud-speed", this.root);
    this.info = el("div", "hud-info", this.root);
    this.flags = el("div", "hud-flags", this.root);
    this.ring = el("div", "hud-com", this.root);
    this.dot = el("div", "hud-com-dot", this.ring);
    const bar = el("div", "hud-progress", this.root);
    this.progress = el("div", "hud-progress-fill", bar);
    this.stickBase = el("div", "stick-base", parent);
    this.stickKnob = el("div", "stick-knob", this.stickBase);
    this.pauseBtn = el("button", "pause-btn", parent);
    this.pauseBtn.dataset.act = "pause";
    this.pauseBtn.textContent = "II";
    this.overlay = el("div", "overlay", parent);
  }

  /** cx, cy: the input sample fed to the simulation. */
  update(ses: Session, cx: number, cy: number, ui: UiContext, stick: { ox: number; oy: number; x: number; y: number } | null): void {
    const calm = ui.calm;
    const st = ses.run.live();
    const p = ses.cur;
    const sled = isSled(ses.discipline);
    const digits = ses.discipline === "sane" ? 3 : 2;
    this.time.textContent = fmtTime(st.time, digits);
    this.speed.innerHTML = `${(p.v * 3.6).toFixed(0)} <small>${t("hud.speed")}</small>`;
    const mode = ses.mode === "assisted" ? t("mode.assisted") : t("mode.manual");
    const parts = [`${t("hud.g")} ${st.gLoad.toFixed(2)}`];
    if (sled) parts.push(`${t("hud.hits")} ${st.hits}`);
    else {
      parts.push(`${t("hud.gates")} ${st.gatesPassed}/${ses.gates.length}` + (st.missed ? ` (${st.missed} ${t("hud.missed")})` : ""));
      if (st.lastJump !== null) parts.push(`${t("hud.jump")} ${st.lastJump.toFixed(1)} m`);
    }
    parts.push(mode);
    if (calm) parts.push(t("hud.calm"));
    parts.push(`${this.fps.toFixed(0)} ${t("hud.fps")}`);
    this.info.textContent = parts.join(" · ");
    const flags: string[] = [];
    if (st.skid) flags.push(t("hud.skid"));
    if (st.air) flags.push(t("hud.air"));
    if (st.pushing && ses.phase === "RUN") flags.push(t("hud.push"));
    if (st.hitNow) flags.push(t("hud.hit"));
    if (st.stab) flags.push(t("hud.stab"));
    this.flags.textContent = flags.join(" ");
    const R = 32;
    this.dot.style.left = `${R + cx * (R - 6) - 6}px`;
    this.dot.style.top = `${R - cy * (R - 6) - 6}px`;
    this.dot.classList.toggle("hot", st.skid || st.hitNow || Math.abs(cx) > 0.8);
    const sFin = ses.run.sFin;
    this.progress.style.width = `${Math.min(100, (p.s / sFin) * 100).toFixed(1)}%`;
    // split vs ghost
    if (st.splits.length > this.shownSplits) {
      const i = st.splits.length - 1;
      const g = ses.ghost.live().splits[i];
      if (g !== undefined) {
        const d = st.splits[i] - g;
        this.splitEl.textContent = `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(digits)}`;
        this.splitEl.className = `hud-split ${d <= 0 ? "green" : "red"}`;
      } else {
        this.splitEl.textContent = fmtTime(st.splits[i], digits);
        this.splitEl.className = "hud-split";
      }
      this.shownSplits = st.splits.length;
      this.splitUntil = performance.now() + 2000;
    }
    if (performance.now() > this.splitUntil) this.splitEl.textContent = "";
    if (stick) {
      this.stickBase.style.display = "block";
      this.stickBase.style.left = `${stick.ox - 70}px`;
      this.stickBase.style.top = `${stick.oy - 70}px`;
      this.stickKnob.style.left = `${stick.x - stick.ox + 70 - 22}px`;
      this.stickKnob.style.top = `${stick.y - stick.oy + 70 - 22}px`;
    } else this.stickBase.style.display = "none";
    this.pauseBtn.style.display = ui.touchUi && ses.phase === "RUN" && !ui.paused ? "block" : "none";
    this.overlayFor(ses, ui);
  }

  resetRun(): void {
    this.shownSplits = 0;
    this.splitUntil = 0;
    this.splitEl.textContent = "";
  }

  private lastOverlay = "";
  private overlayFor(ses: Session, ui: UiContext): void {
    let html = "";
    const sled = isSled(ses.discipline);
    const ctlKey = !sled ? "ski" : ses.discipline === "bob" ? "bob" : ses.discipline === "sane" ? "luge" : "skeleton";
    const digits = ses.discipline === "sane" ? 3 : 2;
    const again = ui.touchUi ? `<p>${btn("again", t("btn.again"), "big")}</p>` : `<p class="dim">${t("result.again")}</p>`;
    if (ui.paused) {
      html = `<h2>${t("pause")}</h2><p>${btn("resume", t("btn.resume"), "big")} ${ui.control === "tilt" ? btn("recal", t("btn.recal")) : ""} ${btn("again", t("btn.again"))}</p>`;
    } else if (ses.phase === "READY") {
      const mode = ses.mode === "assisted" ? t("mode.assisted") : t("mode.manual");
      html = `<h1>${t("title")}</h1><p>${DISCIPLINES.map((d) => btn(`disc-${d}`, t(`disc.${d}` as Key), ses.discipline === d ? "on" : "")).join("")}</p>`;
      if (ui.touchUi) {
        const sens = (["low", "mid", "high"] as const).map((s) => btn(`sens-${s}`, t(`sens.${s}` as Key), ui.sensitivity === s ? "on" : "")).join("");
        html += `<p>${btn("ctl-tilt", t("ctl.tilt"), ui.control === "tilt" ? "on" : "")}${btn("ctl-touch", t("ctl.touch"), ui.control === "touch" ? "on" : "")}` +
          ` ${btn("mode", `${t("btn.mode")}: ${mode}`)}</p>`;
        if (ui.control === "tilt") {
          html += `<p class="dim">${t("sens.label")}: ${sens}</p>`;
          html += `<h2>${ui.tiltLive ? t("ready.tap") : t("ctl.noSensor")}</h2><p class="dim">${t(`ready.tiltControls.${ctlKey}` as Key)}</p>`;
        } else {
          if (ui.tiltDenied) html += `<p class="dim">${t("ctl.denied")}</p>`;
          html += `<h2>${t("ready.touchTap")}</h2><p class="dim">${t(`ready.touchControls.${ctlKey}` as Key)}</p>`;
        }
      } else {
        html += `<p>${t("ready.hint")}</p><p class="dim">${t(`ready.controls.${ctlKey}` as Key)}</p><p class="dim">${mode}</p>`;
      }
    } else if (ses.phase === "FINISH") {
      const r = ses.run.result();
      const g = ses.ghost.result();
      const d = r.timeExact - g.timeExact;
      const vs = g.finished ? ` <small>(${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(digits)} ${t("result.vsGhost")})</small>` : "";
      html = `<h2>${t("result.finish")}: ${fmtTime(r.timeExact, digits)}${vs}</h2>` +
        `<p>${t("result.splits")}: ${r.splits.map((x) => fmtTime(x, digits)).join(" / ")}</p>` +
        `<p>${t("result.vmax")}: ${r.vmax.toFixed(1)} km/h · ${t("result.gmax")}: ${r.gmax.toFixed(2)}</p>` +
        (r.jumps.length ? `<p>${t("result.jumps")}: ${r.jumps.map((j) => j.length.toFixed(1) + " m").join(", ")}</p>` : "") +
        (r.missed ? `<p>${t("hud.gates")}: ${r.missed} ${t("hud.missed")}</p>` : "") +
        (sled ? `<p>${t("hud.hits")}: ${r.hits ?? 0}</p>` : "") + again;
    } else if (ses.phase === "CRASH") {
      const c = ses.run.result().crash;
      const why = c ? `${t(`crash.${c.kind}` as Key)} ${t("crash.at")} ${c.s.toFixed(0)} m` : "";
      html = `<h2>${t("result.dnf")}</h2><p>${why}</p>${again}`;
    }
    if (html !== this.lastOverlay) {
      this.overlay.innerHTML = html;
      this.overlay.style.display = html ? "flex" : "none";
      this.lastOverlay = html;
    }
  }
}
