// Debug HUD (M0): time, speed, G, centre-of-mass dot, skid flag, jump length, gates.
import { t, type Key } from "../i18n";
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
    el("div", "rotate", parent).textContent = t("rotate");
  }

  /** cx, cy: the input sample fed to the simulation. */
  update(ses: Session, cx: number, cy: number, ui: UiContext, stick: { ox: number; oy: number; x: number; y: number } | null): void {
    const calm = ui.calm;
    const st = ses.sim.st;
    const p = ses.cur;
    this.time.textContent = fmtTime(st.t);
    this.speed.innerHTML = `${(p.v * 3.6).toFixed(0)} <small>${t("hud.speed")}</small>`;
    const passed = st.gatePassed.filter(Boolean).length;
    const jump = st.lastJump ? ` · ${t("hud.jump")} ${st.lastJump.length.toFixed(1)} m` : "";
    const mode = ses.mode === "assisted" ? t("mode.assisted") : t("mode.manual");
    this.info.textContent = `${t("hud.g")} ${st.gLoad.toFixed(2)} · ${t("hud.gates")} ${passed}/${ses.gates.length}` +
      (st.missed ? ` (${st.missed} ${t("hud.missed")})` : "") + jump + ` · ${mode}` +
      (calm ? ` · ${t("hud.calm")}` : "") + ` · ${this.fps.toFixed(0)} ${t("hud.fps")}`;
    const flags: string[] = [];
    if (st.skid > 0) flags.push(t("hud.skid"));
    if (st.air) flags.push(t("hud.air"));
    this.flags.textContent = flags.join(" ");
    const R = 32;
    this.dot.style.left = `${R + cx * (R - 6) - 6}px`;
    this.dot.style.top = `${R - cy * (R - 6) - 6}px`;
    this.dot.classList.toggle("hot", st.skid > 0 || Math.abs(cx) > 0.8);
    const sFin = ses.sim.sFin;
    this.progress.style.width = `${Math.min(100, (p.s / sFin) * 100).toFixed(1)}%`;
    // split vs ghost
    if (st.splits.length > this.shownSplits) {
      const i = st.splits.length - 1;
      const g = ses.ghost.st.splits[i];
      if (g !== undefined) {
        const d = st.splits[i] - g;
        this.splitEl.textContent = `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(2)}`;
        this.splitEl.className = `hud-split ${d <= 0 ? "green" : "red"}`;
      } else {
        this.splitEl.textContent = fmtTime(st.splits[i]);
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
    const st = ses.sim.st;
    const again = ui.touchUi ? `<p>${btn("again", t("btn.again"), "big")}</p>` : `<p class="dim">${t("result.again")}</p>`;
    if (ui.paused) {
      html = `<h2>${t("pause")}</h2><p>${btn("resume", t("btn.resume"), "big")} ${ui.control === "tilt" ? btn("recal", t("btn.recal")) : ""} ${btn("again", t("btn.again"))}</p>`;
    } else if (ses.phase === "READY") {
      const mode = ses.mode === "assisted" ? t("mode.assisted") : t("mode.manual");
      html = `<h1>${t("title")}</h1>`;
      if (ui.touchUi) {
        const sens = (["low", "mid", "high"] as const).map((s) => btn(`sens-${s}`, t(`sens.${s}` as Key), ui.sensitivity === s ? "on" : "")).join("");
        html += `<p>${btn("ctl-tilt", t("ctl.tilt"), ui.control === "tilt" ? "on" : "")}${btn("ctl-touch", t("ctl.touch"), ui.control === "touch" ? "on" : "")}` +
          ` ${btn("mode", `${t("btn.mode")}: ${mode}`)}</p>`;
        if (ui.control === "tilt") {
          html += `<p class="dim">${t("sens.label")}: ${sens}</p>`;
          html += `<h2>${ui.tiltLive ? t("ready.tap") : t("ctl.noSensor")}</h2><p class="dim">${t("ready.tiltControls")}</p>`;
        } else {
          if (ui.tiltDenied) html += `<p class="dim">${t("ctl.denied")}</p>`;
          html += `<h2>${t("ready.touchTap")}</h2><p class="dim">${t("ready.touchControls")}</p>`;
        }
      } else {
        html += `<p>${t("ready.hint")}</p><p class="dim">${t("ready.controls")}</p><p class="dim">${mode}</p>`;
      }
    } else if (ses.phase === "FINISH") {
      const g = ses.ghost.st;
      const vs = g.finished ? ` <small>(${st.timeExact - g.timeExact >= 0 ? "+" : "−"}${Math.abs(st.timeExact - g.timeExact).toFixed(2)} ${t("result.vsGhost")})</small>` : "";
      html = `<h2>${t("result.finish")}: ${fmtTime(st.timeExact)}${vs}</h2>` +
        `<p>${t("result.splits")}: ${st.splits.map((x) => fmtTime(x)).join(" / ")}</p>` +
        `<p>${t("result.vmax")}: ${(st.vmax * 3.6).toFixed(1)} km/h · ${t("result.gmax")}: ${st.gmax.toFixed(2)}</p>` +
        (st.jumps.length ? `<p>${t("result.jumps")}: ${st.jumps.map((j) => j.length.toFixed(1) + " m").join(", ")}</p>` : "") +
        (st.missed ? `<p>${t("hud.gates")}: ${st.missed} ${t("hud.missed")}</p>` : "") + again;
    } else if (ses.phase === "CRASH") {
      const c = st.crash;
      const why = c ? (c.kind === "net" ? t("crash.net") : t("crash.landing")) + ` ${t("crash.at")} ${c.s.toFixed(0)} m` : "";
      html = `<h2>${t("result.dnf")}</h2><p>${why}</p>${again}`;
    }
    if (html !== this.lastOverlay) {
      this.overlay.innerHTML = html;
      this.overlay.style.display = html ? "flex" : "none";
      this.lastOverlay = html;
    }
  }
}
