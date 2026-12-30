// Sjezd: grey piste (M0), ice trough (M1), tilt / touch / keyboard controls (M2), menu, starts and results (M3),
// feel: camera shake and jolts, body parts, particles and ride sound (M4).
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { CameraRig } from "./camera/rig";
import { isSled, lerpPose } from "./game/run";
import { Session, type Mode } from "./game/session";
import { DISCIPLINES, type DisciplineId } from "./data/disciplines";
import { isTouchDevice, loadSettings, saveSettings } from "./game/settings";
import { digitsOf, fmtTime, Hud, type Screen, type UiContext } from "./hud/hud";
import { beep, finishTone, gateTone, goTone, setSound, splitTone, unlockAudio } from "./audio/beep";
import { RideSound } from "./audio/layers";
import { Body } from "./render/body";
import { Particles } from "./render/particles";
import { getRecord, getReplay, saveReplay, submitRecord } from "./game/records";
import { decodeReplay, type Replay } from "./game/replay";
import { setLang, t, type Key, type Lang } from "./i18n";
import { Com } from "./input/com";
import { Gyro, type Sensitivity } from "./input/gyro";
import { Keyboard } from "./input/keyboard";
import { Touch } from "./input/touch";
import { buildSky } from "./render/sky";
import { DynamicResolution } from "./render/perf";
import { basisAt, surfaceOf } from "./render/world";
import { DT } from "./sim/const";
import { initStage, tryFullscreen } from "./input/stage";

const params = new URLSearchParams(location.search);
if (params.has("gyrotest")) {
  initStage(document.getElementById("stage") as HTMLElement);
  void import("./input/gyroTest").then((m) => m.runGyroTest(document.getElementById("ui") as HTMLElement));
} else {
  startGame();
}

function startGame(): void {
  const canvas = document.getElementById("c") as HTMLCanvasElement;
  const ui = document.getElementById("ui") as HTMLElement;
  const engine = new Engine(canvas, true, { stencil: false, preserveDrawingBuffer: false }, true);
  // Cap the render resolution at 2x device pixels (phones report 3x).
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2));
  const scene = new Scene(engine);
  buildSky(scene);
  // headless tools: ?fixedres keeps the native resolution (shots), ?scale=N renders N times coarser (smoke runs
  // on a slow software renderer); both switch the dynamic resolution off
  const scale = Number(params.get("scale"));
  if (scale > 0) engine.setHardwareScalingLevel(scale);
  const dynRes = params.has("fixedres") || scale > 0 ? null : new DynamicResolution(engine);
  const hemi = new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.65;
  hemi.groundColor = new Color3(0.35, 0.38, 0.45);
  const sun = new DirectionalLight("sun", new Vector3(-0.4, -1, 0.5), scene);
  sun.intensity = 0.55;

  const settings = loadSettings();
  const wanted = params.get("d") as DisciplineId | null;
  const direct = wanted !== null && DISCIPLINES.includes(wanted);
  const ses = new Session(direct ? wanted : settings.discipline);
  ses.mode = settings.mode;
  const rig = new CameraRig(scene);
  const body = new Body(scene, rig.cam);
  const particles = new Particles(scene);
  const ride = new RideSound();
  const blurEl = document.getElementById("edge-blur");
  const hud = new Hud(ui);
  const kb = new Keyboard();
  const touch = new Touch(window);
  const gyro = new Gyro();
  const com = new Com(kb, touch, gyro);
  const touchUi = isTouchDevice();
  rig.calm = settings.calm;
  gyro.sensitivity = settings.sensitivity;
  setSound(settings.sound);

  // Q4: tilt is the default on phones; iOS needs a tap on the tilt button to grant permission.
  com.setMode(settings.control ?? (touchUi && Gyro.supported() ? "tilt" : "touch"));
  if (com.mode === "tilt" && !gyro.needsPermission()) void gyro.enable();

  // Both tracks share the scene. Each track's code is loaded and built only when a discipline on it is
  // picked (plan ch. 13.4); only one track is enabled.
  const tracks = new Map<string, AbstractMesh[]>();
  const pending = new Set<string>();
  function showTrack(): void {
    const id = ses.frame.recipe.id;
    for (const [k, meshes] of tracks) for (const m of meshes) m.setEnabled(k === id);
    if (tracks.has(id) || pending.has(id)) return;
    pending.add(id);
    const frame = ses.frame, gates = ses.gates, sFin = ses.run.sFin;
    const load: Promise<() => void> = isSled(ses.discipline)
      ? import("./render/troughMesh").then((m) => () => m.buildTrough(scene, frame, sFin))
      : import("./render/pisteMesh").then((m) => () => m.buildPiste(scene, frame, gates, sFin));
    void load.then((build) => {
      const n = scene.meshes.length;
      build();
      tracks.set(id, scene.meshes.slice(n));
      pending.delete(id);
      showTrack();
    });
  }

  // Coach ghost: translucent box silhouette, sized per discipline
  const ghostMat = new StandardMaterial("ghost", scene);
  ghostMat.diffuseColor = new Color3(0.3, 0.9, 1.0);
  ghostMat.emissiveColor = new Color3(0.1, 0.4, 0.5);
  ghostMat.alpha = 0.35;
  const GHOST_SIZE: Record<DisciplineId, [number, number, number]> = {
    sjezd: [0.5, 1.7, 0.35], bob: [0.8, 0.8, 2.8], skeleton: [0.45, 0.3, 1.8], sane: [0.45, 0.3, 1.8],
  };
  const ghost = CreateBox("ghost", { size: 1 }, scene);
  ghost.material = ghostMat;
  ghost.isPickable = false;
  ghost.rotationQuaternion = new Quaternion();

  let paused = false;
  let acc = 0;
  let readyAt = performance.now();
  let screen: Screen = "menu";
  let note = "";
  let lastPb: UiContext["lastPb"] = null;
  let records: UiContext["records"] = {};
  const loadRecords = () => {
    records = Object.fromEntries(DISCIPLINES.map((d) => [d, getRecord(d, ses.mode)]).filter(([, r]) => r));
  };
  loadRecords();

  // personal-record ghost: decoded and checked by replay once per stored record
  let ghostCache: { raw: string; rep: Replay | null } | null = null;
  function pbGhost(): Replay | null {
    if (settings.ghost !== "pb") return null;
    const raw = getReplay(ses.discipline, ses.mode);
    if (!raw) return null;
    if (ghostCache?.raw !== raw) {
      const rep = decodeReplay(raw);
      ghostCache = { raw, rep: rep && ses.checkReplay(rep) ? rep : null };
    }
    return ghostCache.rep;
  }

  /** Back to the start line: READY (restart, plan ch. 9.1: under 0.5 s) or the menu. */
  function restart(phase: "READY" | "MENU" = "READY", bot = false): void {
    ses.botStart = bot;
    ses.ghostReplay = bot ? null : pbGhost();
    ses.reset(phase);
    kb.reset();
    hud.resetRun();
    acc = 0;
    paused = false;
    note = "";
    lastPb = null;
    screen = "menu";
    readyAt = performance.now();
  }
  if (direct) restart("READY");
  showTrack();

  function setDiscipline(d: DisciplineId): void {
    ses.discipline = d;
    settings.discipline = d;
    saveSettings(settings);
    restart("READY");
    showTrack();
    onDiscipline();
  }
  let onDiscipline = () => {};

  function setMode(m: Mode): void {
    ses.mode = m;
    settings.mode = m;
    saveSettings(settings);
    loadRecords();
    restart(ses.phase === "MENU" ? "MENU" : "READY");
  }

  function go(): void {
    if (ses.phase !== "READY") return;
    if (com.mode === "tilt" && gyro.live) gyro.calibrate();
    ses.go();
  }

  function setControl(m: "tilt" | "touch"): void {
    if (m === "tilt") {
      void gyro.enable().then((ok) => {
        com.setMode(ok ? "tilt" : "touch");
        settings.control = com.mode;
        saveSettings(settings);
      });
    } else {
      com.setMode("touch");
      settings.control = "touch";
      saveSettings(settings);
    }
  }

  function share(): void {
    const o = ses.result;
    if (!o || o.status !== "finish") return;
    const text = t("share.text")
      .replace("{disc}", t(`disc.${ses.discipline}` as Key))
      .replace("{mode}", t(`mode.${ses.mode}` as Key))
      .replace("{time}", fmtTime(o.timeMs / 1000, digitsOf(ses.discipline)));
    const url = location.origin + location.pathname;
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      nav.share({ text, url }).then(() => (note = t("share.done")), () => {});
    } else {
      void navigator.clipboard?.writeText(`${text} ${url}`).then(() => (note = t("share.copied")), () => {});
    }
  }

  // iOS grants motion data only from a gesture that ends (touchend, click), not from pointerdown;
  // a refusal falls back to touch control
  let asking = false;
  const askTilt = (): void => {
    if (asking || com.mode !== "tilt" || !gyro.needsPermission() || gyro.enabled || gyro.denied) return;
    asking = true;
    void gyro.enable().then((ok) => {
      asking = false;
      if (!ok) com.setMode("touch");
    });
  };
  window.addEventListener("touchend", askTilt);
  window.addEventListener("click", askTilt);

  // any first gesture unlocks WebAudio (iOS)
  window.addEventListener("pointerdown", unlockAudio);
  window.addEventListener("keydown", unlockAudio);

  kb.on("KeyR", () => restart("READY"));
  kb.on("KeyC", () => {
    rig.calm = !rig.calm;
    settings.calm = rig.calm;
    saveSettings(settings);
  });
  kb.on("Escape", () => {
    if (ses.running) paused = !paused;
    else if (ses.phase === "MENU") screen = "menu";
    else restart("MENU");
  });
  kb.on("KeyM", () => setMode(ses.mode === "manual" ? "assisted" : "manual"));
  DISCIPLINES.forEach((d, i) => kb.on(`Digit${i + 1}`, () => setDiscipline(d)));
  kb.on("Space", () => {
    if (ses.phase === "MENU" && screen === "menu") setDiscipline(ses.discipline);
    else go();
  });
  kb.on("Enter", () => {
    if (ses.phase === "OUTRUN" || ses.phase === "CRASH" || ses.phase === "DNF") restart("READY");
  });
  touch.onRestart = () => restart("READY");
  touch.onTap = () => {
    // a short delay keeps the tap that closed a result screen from starting the next run
    if (touchUi) tryFullscreen();
    if (ses.phase === "READY" && !paused && performance.now() - readyAt > 250) {
      if (com.mode === "tilt" && !gyro.live) return;
      go();
    }
  };

  ui.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button") as HTMLButtonElement | null;
    if (!b) return;
    const act = b.dataset.act ?? "";
    if (act === "pause") paused = true;
    else if (act === "resume") paused = false;
    else if (act === "recal") {
      gyro.calibrate();
      paused = false;
    } else if (act === "again") restart("READY");
    else if (act === "menu") restart("MENU");
    else if (act === "settings") screen = "settings";
    else if (act === "back") screen = "menu";
    else if (act === "share") share();
    else if (act.startsWith("mode-")) setMode(act.slice(5) as Mode);
    else if (act.startsWith("disc-")) setDiscipline(act.slice(5) as DisciplineId);
    else if (act === "ctl-tilt") setControl("tilt");
    else if (act === "ctl-touch") setControl("touch");
    else if (act.startsWith("sens-")) {
      gyro.sensitivity = act.slice(5) as Sensitivity;
      settings.sensitivity = gyro.sensitivity;
      saveSettings(settings);
    } else if (act === "calm-on" || act === "calm-off") {
      rig.calm = act === "calm-on";
      settings.calm = rig.calm;
      saveSettings(settings);
    } else if (act === "sound-on" || act === "sound-off") {
      settings.sound = act === "sound-on";
      setSound(settings.sound);
      saveSettings(settings);
    } else if (act === "ghost-pb" || act === "ghost-coach") {
      settings.ghost = act === "ghost-pb" ? "pb" : "coach";
      saveSettings(settings);
    } else if (act === "lang-cs" || act === "lang-en") setLang(act.slice(5) as Lang);
  });
  ui.addEventListener("change", (e) => {
    const i = e.target as HTMLInputElement;
    if (!i.classList?.contains("nick")) return;
    const v = i.value.trim().replace(/[<>"&]/g, "").slice(0, 16);
    if (v) settings.nick = v;
    saveSettings(settings);
  });

  if (import.meta.env.DEV || params.has("debug")) {
    void import("./game/debugPanel").then((m) => (onDiscipline = m.openDebugPanel(ses, () => restart("READY"), setDiscipline)));
  }

  // ?debug hook for npm run shots: the reference rider drives to s, then the picture freezes (or the player rides on)
  let frozen = false;
  if (params.has("debug")) {
    (window as unknown as { sjezdSeek: (s: number, freeze?: boolean) => void }).sjezdSeek = (s, freeze = true) => {
      restart("READY", true);
      ses.startNow();
      while (ses.running && ses.cur.s < s) ses.step(ses.run.bot());
      frozen = freeze;
    };
    (window as unknown as { sjezdLength: () => number }).sjezdLength = () => ses.run.sFin;
    (window as unknown as { sjezdReady: () => boolean }).sjezdReady = () => tracks.has(ses.frame.recipe.id);
    // budgets (plan ch. 13.4): draw calls and triangles of the last frame
    const w = window as unknown as { sjezdScene: unknown; sjezdStats: () => string };
    w.sjezdScene = scene;
    w.sjezdStats = () => {
      const active = scene.getActiveMeshes();
      let tris = 0;
      for (let i = 0; i < active.length; i++) {
        const m = active.data[i];
        tris += (m.getTotalIndices() / 3) * Math.max(1, (m as unknown as { thinInstanceCount?: number }).thinInstanceCount ?? 1);
      }
      return `meshes ${active.length} · tris ${Math.round(tris / 1000)}k · scaling ${engine.getHardwareScalingLevel().toFixed(2)}`;
    };
  }

  function onEvents(): void {
    for (const ev of ses.events.splice(0)) {
      if (ev === "beep") beep();
      else if (ev === "go") goTone();
      else if (ev === "finish") {
        finishTone();
        if (ses.result && !ses.botStart) {
          lastPb = submitRecord(ses.discipline, ses.mode, ses.result.timeMs, ses.run.result().splits);
          const rep = lastPb.isNew ? ses.replay() : null;
          if (rep) saveReplay(ses.discipline, ses.mode, rep);
          loadRecords();
        }
      } else if (ev === "crash") ride.hit(8);
    }
  }

  // event tones from the live numbers: gate passed, split (green = ahead of the Coach), wall touch
  let seenGates = 0, seenSplits = 0, seenHits = 0;
  function onLive(): void {
    const l = ses.run.live();
    if (l.gatesPassed < seenGates || l.splits.length < seenSplits || l.hits < seenHits) seenGates = seenSplits = seenHits = 0;
    if (l.gatesPassed > seenGates) gateTone();
    if (l.splits.length > seenSplits) {
      const i = l.splits.length - 1;
      const g = ses.ghost.live().splits[i];
      splitTone(g === undefined || l.splits[i] <= g);
    }
    if (l.hits > seenHits) ride.hit(l.hitV);
    seenGates = l.gatesPassed;
    seenSplits = l.splits.length;
    seenHits = l.hits;
  }

  /** Camera feel, body parts, particles and ride sound for this frame. */
  function feel(pose: ReturnType<typeof lerpPose>, dt: number): void {
    const d = ses.discipline;
    const sled = isSled(d);
    const live = ses.run.live();
    const riding = ses.run.moving() && ses.phase !== "MENU" && ses.phase !== "READY";
    const f = riding ? { live, d, dt } : null;
    if (sled) rig.updateSled(ses.frame, pose, d, f);
    else rig.update(ses.frame, pose, undefined, f);
    body.update(ses.phase === "MENU" ? null : d, pose.post);
    if (blurEl) {
      blurEl.style.opacity = rig.blur.toFixed(2);
      blurEl.style.display = rig.blur > 0.01 ? "block" : "none";
    }
    const on = riding && !paused && !frozen && dt > 0;
    if (!riding || dt === 0) particles.idle();
    else if (sled) {
      const s = surfaceOf(ses.frame, pose, true);
      const side = s.b.r.scale(Math.cos(pose.beta)).addInPlace(s.b.n.scale(Math.sin(pose.beta)));
      const at = s.pos.add(s.b.f.scale(1.2)).addInPlace(side.scale(Math.sign(live.hitV) * 0.5));
      particles.sled(at, s.b.f, side, s.up, live.hits, live.hitV, live.stab, dt);
    } else {
      const b = basisAt(ses.frame, pose.s);
      const s = surfaceOf(ses.frame, pose, false);
      const brake = Math.max(0, -com.last.cy);
      particles.ski(s.pos.add(b.f.scale(1.2)), b.f, b.r, pose.air ? 0 : pose.v, pose.air ? 0 : live.skidAmt, pose.air ? 0 : brake, -Math.sign(pose.psi));
    }
    if (riding) onLive();
    ride.update({
      sled, on, v: pose.v, post: pose.post, air: pose.air, aLat: live.aLat, skid: live.skidAmt, grip: live.grip, aN: live.aN,
    });
  }

  let fpsAcc = 0, fpsN = 0;
  engine.runRenderLoop(() => {
    const raw = engine.getDeltaTime() / 1000;
    const dt = Math.min(raw, 0.1);
    if (!paused && !frozen && !document.hidden) dynRes?.frame(raw);
    fpsAcc += dt;
    fpsN++;
    if (fpsAcc > 0.5) {
      hud.fps = fpsN / fpsAcc;
      fpsAcc = 0;
      fpsN = 0;
    }
    com.setStarting(ses.phase === "COUNTDOWN" || ses.phase === "START");
    if (!paused && !frozen) {
      acc += dt;
      let n = 0;
      while (acc >= DT && n < 8) {
        ses.step(com.sample(DT));
        acc -= DT;
        n++;
      }
      if (n === 8) acc = 0;
    } else {
      com.sample(0);
    }
    onEvents();
    const alpha = Math.min(1, acc / DT);
    const pose = lerpPose(ses.prev, ses.cur, alpha);
    const d = ses.discipline;
    feel(pose, paused || frozen ? 0 : dt);
    const gp = lerpPose(ses.ghostPrev, ses.ghostCur, alpha);
    const size = GHOST_SIZE[d];
    const gs = surfaceOf(ses.frame, gp, isSled(d));
    ghost.scaling.set(size[0], size[1], size[2]);
    // the record ghost is gold, the Coach cyan
    const pbG = ses.ghostKind === "pb";
    ghostMat.diffuseColor.set(pbG ? 1.0 : 0.3, pbG ? 0.8 : 0.9, pbG ? 0.25 : 1.0);
    ghostMat.emissiveColor.set(pbG ? 0.5 : 0.1, pbG ? 0.35 : 0.4, pbG ? 0.05 : 0.5);
    ghost.position = gs.pos.add(gs.up.scale(size[1] / 2));
    Quaternion.FromLookDirectionLHToRef(gs.b.f, gs.up, ghost.rotationQuaternion!);
    // fade the ghost out when it is close to the eye, so it never blocks the view
    const dist = Vector3.Distance(ghost.position, rig.cam.position);
    ghostMat.alpha = 0.35 * Math.max(0, Math.min(1, (dist - 2) / 6));
    ghost.isVisible = ses.ghost.moving() && ses.phase !== "MENU" && ses.phase !== "READY" && ghostMat.alpha > 0.01;
    const ctx: UiContext = {
      touchUi, control: com.mode, tiltLive: gyro.live, tiltDenied: gyro.denied, tiltAsk: gyro.needsPermission() && !gyro.enabled,
      sensitivity: gyro.sensitivity, paused, calm: rig.calm, screen, sound: settings.sound, ghost: settings.ghost, nick: settings.nick,
      records, lastPb, note,
    };
    hud.update(ses, com.last.cx, com.last.cy, ctx, com.mode === "touch" ? touch.stick : null);
    scene.render();
  });

  initStage(document.getElementById("stage") as HTMLElement, () => engine.resize());
}
