// HUD and screens (plan ch. 14): run HUD, menu with discipline tiles and records, settings,
// countdown, start sequence hints, result card. All text comes from src/i18n.
import { t, lang, type Key } from "../i18n";
import { DISCIPLINES, type DisciplineId } from "../data/disciplines";
import { isSled } from "../game/run";
import { CRASH_FADE, type Session } from "../game/session";
import type { Record_ } from "../game/records";
import type { Sensitivity } from "../input/gyro";
import { startButton } from "../input/stage";
import { START } from "../sim/start";

export type Screen = "menu" | "settings";

/** What the screens need besides the session. */
export interface UiContext {
  touchUi: boolean;
  control: "tilt" | "touch";
  tiltLive: boolean;
  tiltDenied: boolean;
  /** iOS: tilt waits for a tap that grants the motion permission. */
  tiltAsk: boolean;
  sensitivity: Sensitivity;
  paused: boolean;
  calm: boolean;
  screen: Screen;
  sound: boolean;
  ghost: "pb" | "coach";
  nick: string;
  /** Records of the current mode per discipline. */
  records: Partial<Record<DisciplineId, Record_>>;
  /** Record before the last finish and whether the finish beat it. */
  lastPb: { prev: Record_ | null; isNew: boolean } | null;
  /** Short message after Share (copied / shared). */
  note: string;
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

export const digitsOf = (d: DisciplineId) => (d === "sane" ? 3 : 2);
const fmtMs = (ms: number, d: DisciplineId) => fmtTime(ms / 1000, digitsOf(d));
const signed = (x: number, digits: number) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(digits)}`;
const ctlKeyOf = (d: DisciplineId) => (!isSled(d) ? "ski" : d === "bob" ? "bob" : d === "sane" ? "luge" : "skeleton");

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
  private count: HTMLElement;
  private start: HTMLElement;
  private startText: HTMLElement;
  private startBar: HTMLElement;
  private startFill: HTMLElement;
  private startBtn: HTMLElement;
  private fade: HTMLElement;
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
    this.count = el("div", "countdown", parent);
    this.start = el("div", "start-ui", parent);
    this.startText = el("div", "start-text", this.start);
    this.startBar = el("div", "start-bar", this.start);
    this.startFill = el("div", "start-fill", this.startBar);
    this.startBtn = el("div", "start-btn", parent);
    this.fade = el("div", "fade", parent);
    this.stickBase = el("div", "stick-base", parent);
    this.stickKnob = el("div", "stick-knob", this.stickBase);
    this.pauseBtn = el("button", "pause-btn", parent);
    this.pauseBtn.dataset.act = "pause";
    this.pauseBtn.textContent = "II";
    this.overlay = el("div", "overlay", parent);
  }

  /** cx, cy: the input sample fed to the simulation. */
  update(ses: Session, cx: number, cy: number, ui: UiContext, stick: { ox: number; oy: number; x: number; y: number } | null): void {
    const st = ses.run.live();
    const p = ses.cur;
    const d = ses.discipline;
    const sled = isSled(d);
    const digits = digitsOf(d);
    this.root.style.display = ses.phase === "MENU" ? "none" : "block";
    // after the finish the clock shows the official time (interpolated inside the last step, penalties included)
    this.time.textContent = ses.result?.status === "finish" ? fmtMs(ses.result.timeMs, d) : fmtTime(st.time, digits);
    this.speed.innerHTML = `${(p.v * 3.6).toFixed(0)} <small>${t("hud.speed")}</small>`;
    const mode = ses.mode === "assisted" ? t("mode.assisted") : t("mode.manual");
    const parts = [`${t("hud.g")} ${st.gLoad.toFixed(2)}`];
    if (sled) parts.push(`${t("hud.hits")} ${st.hits}`);
    else {
      parts.push(`${t("hud.gates")} ${st.gatesPassed}/${ses.gates.length}` + (st.missed ? ` (${st.missed} ${t("hud.missed")})` : ""));
      if (st.lastJump !== null) parts.push(`${t("hud.jump")} ${st.lastJump.toFixed(1)} m`);
    }
    parts.push(mode);
    if (ui.calm) parts.push(t("hud.calm"));
    parts.push(`${this.fps.toFixed(0)} ${t("hud.fps")}`);
    this.info.textContent = parts.join(" · ");
    const flags: string[] = [];
    if (st.skid) flags.push(t("hud.skid"));
    if (st.air) flags.push(t("hud.air"));
    if (st.hitNow) flags.push(t("hud.hit"));
    if (st.stab) flags.push(t("hud.stab"));
    this.flags.textContent = flags.join(" ");
    const R = 32;
    this.dot.style.left = `${R + cx * (R - 6) - 6}px`;
    this.dot.style.top = `${R - cy * (R - 6) - 6}px`;
    this.dot.classList.toggle("hot", st.skid || st.hitNow || Math.abs(cx) > 0.8);
    // highlighted aero half of the ring (plan ch. 10.3): forward for ski, bob, skeleton; back for luge
    this.ring.classList.toggle("aero-back", d === "sane");
    // the start button sits where the ring is
    this.ring.style.display = ui.touchUi && (ses.phase === "START" || ses.phase === "COUNTDOWN") ? "none" : "";
    this.progress.style.width = `${Math.min(100, (p.s / ses.run.sFin) * 100).toFixed(1)}%`;
    this.splits(ses, st.splits, digits);
    if (stick) {
      this.stickBase.style.display = "block";
      this.stickBase.style.left = `${stick.ox - 70}px`;
      this.stickBase.style.top = `${stick.oy - 70}px`;
      this.stickKnob.style.left = `${stick.x - stick.ox + 70 - 22}px`;
      this.stickKnob.style.top = `${stick.y - stick.oy + 70 - 22}px`;
    } else this.stickBase.style.display = "none";
    this.pauseBtn.style.display = ui.touchUi && ses.running && !ui.paused ? "block" : "none";
    const n = ses.count;
    this.count.textContent = n > 0 ? String(n) : "";
    this.count.style.display = n > 0 ? "block" : "none";
    this.startUi(ses, ui);
    const crashed = ses.phase === "CRASH";
    this.fade.className = crashed ? "fade on" : "fade";
    this.overlayFor(ses, ui);
  }

  private splits(ses: Session, splits: readonly number[], digits: number): void {
    if (splits.length > this.shownSplits) {
      const i = splits.length - 1;
      const g = ses.ghost.live().splits[i];
      if (g !== undefined) {
        const dd = splits[i] - g;
        this.splitEl.textContent = signed(dd, digits);
        this.splitEl.className = `hud-split ${dd <= 0 ? "green" : "red"}`;
      } else {
        this.splitEl.textContent = fmtTime(splits[i], digits);
        this.splitEl.className = "hud-split";
      }
      this.shownSplits = splits.length;
      this.splitUntil = performance.now() + 2000;
    }
    if (performance.now() > this.splitUntil) this.splitEl.textContent = "";
  }

  /** Start sequence prompt, quality bar and the touch start button. */
  private startUi(ses: Session, ui: UiContext): void {
    const ss = ses.run.start;
    const show = ses.phase === "START" && ss !== null && ss.stage !== "done" && !ui.paused;
    this.start.style.display = show ? "block" : "none";
    this.startBtn.style.display = show && ui.touchUi ? "flex" : "none";
    if (!show || !ss) return;
    const kb = !ui.touchUi;
    const key = (k: string) => t(`start.${k}${kb ? ".kb" : ""}` as Key);
    let text = "", bar = -1;
    if (ss.stage === "gate") text = key("gate");
    else if (ss.stage === "poles") {
      text = `${key("poles")} ${ss.taps}/${START.ski.poles}`;
      bar = ss.q;
    } else if (ss.stage === "push") {
      const p = ses.discipline === "bob" || ses.discipline === "skeleton" ? ses.sledParams[ses.discipline].start : null;
      const inZone = p !== null && p.kind === "push" && ses.cur.s >= p.load_s[0];
      text = inZone ? key("load") : key("push");
      bar = ss.q;
      this.start.classList.toggle("hot", inZone);
    } else if (ss.stage === "pull") {
      text = key("pull");
      bar = ss.tension;
    } else if (ss.stage === "paddle") {
      text = `${key("paddle")} ${ss.taps}/3`;
      bar = ss.qs.length ? ss.qs[ss.qs.length - 1] : 0;
    }
    if (ss.stage !== "push") this.start.classList.remove("hot");
    this.startText.textContent = text;
    this.startBar.style.display = bar >= 0 ? "block" : "none";
    this.startFill.style.width = `${Math.round(Math.max(0, bar) * 100)}%`;
    if (ui.touchUi) {
      const b = startButton();
      this.startBtn.style.left = `${b.x - b.r}px`;
      this.startBtn.style.top = `${b.y - b.r}px`;
      this.startBtn.style.width = this.startBtn.style.height = `${2 * b.r}px`;
      this.startBtn.textContent = t("start.action");
    }
  }

  resetRun(): void {
    this.shownSplits = 0;
    this.splitUntil = 0;
    this.splitEl.textContent = "";
  }

  private lastOverlay = "";
  private overlayFor(ses: Session, ui: UiContext): void {
    let html = "";
    if (ui.paused) html = this.pauseHtml(ui);
    else if (ses.phase === "MENU") html = ui.screen === "settings" ? this.settingsHtml(ui) : this.menuHtml(ses, ui);
    else if (ses.phase === "READY") html = this.readyHtml(ses, ui);
    else if (ses.phase === "OUTRUN") html = this.resultHtml(ses, ui);
    else if ((ses.phase === "CRASH" && ses.phaseT >= CRASH_FADE) || ses.phase === "DNF") html = this.dnfHtml(ses, ui);
    if (html !== this.lastOverlay) {
      this.overlay.innerHTML = html;
      this.overlay.style.display = html ? "flex" : "none";
      this.overlay.classList.toggle("card", ses.phase !== "MENU" && ses.phase !== "READY");
      this.lastOverlay = html;
    }
  }

  private pauseHtml(ui: UiContext): string {
    return `<h2>${t("pause")}</h2><p>${btn("resume", t("btn.resume"), "big")} ${ui.control === "tilt" ? btn("recal", t("btn.recal")) : ""} ${btn("again", t("btn.again"))} ${btn("menu", t("btn.menu"))}</p>`;
  }

  private menuHtml(ses: Session, ui: UiContext): string {
    const tiles = DISCIPLINES.map((d) => {
      const r = ui.records[d];
      const pb = r ? `${t("menu.pb")} ${fmtMs(r.timeMs, d)}` : t("menu.noPb");
      return `<button data-act="disc-${d}" class="tile${ses.discipline === d ? " on" : ""}"><b>${t(`disc.${d}` as Key)}</b><small>${pb}</small></button>`;
    }).join("");
    const modes = (["assisted", "manual"] as const).map((m) => btn(`mode-${m}`, t(`mode.${m}` as Key), ses.mode === m ? "on" : "")).join("");
    return `<h1>${t("title")}</h1><div class="tiles">${tiles}</div>` +
      `<p>${modes} ${btn("settings", t("btn.settings"))}</p><p class="dim">${t(`mode.${ses.mode}.hint` as Key)}</p>` +
      (ui.touchUi ? "" : `<p class="dim">${t("menu.keys")}</p>`);
  }

  private settingsHtml(ui: UiContext): string {
    const row = (label: string, body: string) => `<p><span class="lbl">${label}</span>${body}</p>`;
    const opt = (act: string, label: string, on: boolean) => btn(act, label, on ? "on" : "");
    let h = `<h2>${t("btn.settings")}</h2>`;
    if (ui.touchUi) {
      h += row(t("set.control"), opt("ctl-tilt", t("ctl.tilt"), ui.control === "tilt") + opt("ctl-touch", t("ctl.touch"), ui.control === "touch"));
      h += row(t("sens.label"), (["low", "mid", "high"] as const).map((s) => opt(`sens-${s}`, t(`sens.${s}` as Key), ui.sensitivity === s)).join(""));
      if (ui.tiltDenied) h += `<p class="dim">${t("ctl.denied")}</p>`;
    }
    h += row(t("set.calm"), opt("calm-on", t("set.on"), ui.calm) + opt("calm-off", t("set.off"), !ui.calm));
    h += row(t("set.sound"), opt("sound-on", t("set.on"), ui.sound) + opt("sound-off", t("set.off"), !ui.sound));
    h += row(t("set.ghost"), opt("ghost-pb", t("ghost.pb"), ui.ghost === "pb") + opt("ghost-coach", t("ghost.coach"), ui.ghost === "coach"));
    h += row(t("set.lang"), opt("lang-cs", "Čeština", lang === "cs") + opt("lang-en", "English", lang === "en"));
    const nick = ui.nick.replace(/[<>"&]/g, "");
    h += row(t("set.nick"), `<input class="nick" maxlength="16" value="${nick}" data-act="nick">`);
    return h + `<p>${btn("back", t("btn.back"), "big")}</p>`;
  }

  private readyHtml(ses: Session, ui: UiContext): string {
    const d = ses.discipline;
    const ck = ctlKeyOf(d);
    const mode = t(`mode.${ses.mode}` as Key);
    const r = ui.records[d];
    let h = `<h2>${t(`disc.${d}` as Key)} · ${mode}</h2>`;
    if (r) h += `<p class="dim">${t("menu.pb")} ${fmtMs(r.timeMs, d)} · ${t("set.ghost")}: ${t(ses.ghostKind === "pb" ? "ghost.pb" : "ghost.coach")}</p>`;
    if (ui.touchUi && ui.control === "tilt") {
      h += `<h2>${ui.tiltLive ? t("ready.tap") : ui.tiltAsk ? t("ctl.allow") : t("ctl.noSensor")}</h2><p class="dim">${t(`ready.tiltControls.${ck}` as Key)}</p>`;
    } else if (ui.touchUi) {
      h += `<h2>${t("ready.touchTap")}</h2><p class="dim">${t(`ready.touchControls.${ck}` as Key)}</p>`;
    } else {
      h += `<h2>${t("ready.space")}</h2><p class="dim">${t(`ready.controls.${ck}` as Key)}</p>`;
    }
    h += `<p class="dim">${t(`ready.start.${ck}${ui.touchUi ? "" : ".kb"}` as Key)}</p>`;
    return h + `<p>${btn("menu", t("btn.menu"))}</p>`;
  }

  private resultHtml(ses: Session, ui: UiContext): string {
    const d = ses.discipline;
    const digits = digitsOf(d);
    const o = ses.result!;
    const r = ses.run.result();
    const g = ses.ghost.result();
    let h = `<h2>${t("result.finish")}: ${fmtMs(o.timeMs, d)}</h2>`;
    if (o.penalty > 0) h += `<p class="dim">${t("result.penalty")} +${o.penalty.toFixed(1)} s (${r.missed} ${t("hud.missed")})</p>`;
    const pb = ui.lastPb;
    if (pb?.isNew) h += `<p class="pb">${pb.prev ? `${t("result.newPb")} (${signed((o.timeMs - pb.prev.timeMs) / 1000, digits)})` : t("result.firstPb")}</p>`;
    else if (pb?.prev) h += `<p>${t("result.vsPb")} ${signed((o.timeMs - pb.prev.timeMs) / 1000, digits)}</p>`;
    if (g.finished && ses.ghostKind === "coach") h += `<p class="dim">${t("result.vsGhost")} ${signed(r.timeExact - g.timeExact, digits)}</p>`;
    h += `<p>${t("result.splits")}: ${r.splits.map((x) => fmtTime(x, digits)).join(" / ")}</p>` +
      `<p>${t("result.vmax")}: ${r.vmax.toFixed(1)} km/h · ${t("result.gmax")}: ${r.gmax.toFixed(2)}</p>` +
      (r.jumps.length ? `<p>${t("result.jumps")}: ${r.jumps.map((j) => j.length.toFixed(1) + " m").join(", ")}</p>` : "") +
      (isSled(d) ? `<p>${t("hud.hits")}: ${r.hits ?? 0}</p>` : "");
    h += `<p>${btn("again", t("btn.again"), "big")} ${btn("share", t("btn.share"))} ${btn("menu", t("btn.menu"))}</p>`;
    if (ui.note) h += `<p class="dim">${ui.note}</p>`;
    else if (!ui.touchUi) h += `<p class="dim">${t("result.again")}</p>`;
    return h;
  }

  private dnfHtml(ses: Session, ui: UiContext): string {
    const o = ses.result!;
    const c = ses.run.result().crash;
    const why = ses.phase === "DNF" ? t("crash.gate") : c ? t(`crash.${c.kind}` as Key) : "";
    return `<h2>${t("result.dnf")}</h2><p>${why} ${t("crash.at")} ${o.s.toFixed(0)} m</p>` +
      `<p>${btn("again", t("btn.again"), "big")} ${btn("menu", t("btn.menu"))}</p>` + (ui.touchUi ? "" : `<p class="dim">${t("result.again")}</p>`);
  }
}
