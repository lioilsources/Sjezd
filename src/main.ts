// Sjezd: grey piste (M0) and ice trough (M1) with tilt / touch / keyboard controls (M2 input).
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { CameraRig } from "./camera/rig";
import { isSled, lerpPose } from "./game/run";
import { Session } from "./game/session";
import { DISCIPLINES, type DisciplineId } from "./data/disciplines";
import { isTouchDevice, loadSettings, saveSettings } from "./game/settings";
import { Hud, type UiContext } from "./hud/hud";
import { Com } from "./input/com";
import { Gyro, type Sensitivity } from "./input/gyro";
import { Keyboard } from "./input/keyboard";
import { Touch } from "./input/touch";
import { buildPiste } from "./render/pisteMesh";
import { buildTrough } from "./render/troughMesh";
import { surfaceOf } from "./render/world";
import { DT } from "./sim/const";
import { initStage, tryLandscapeLock } from "./input/stage";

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
  scene.clearColor = new Color4(0.62, 0.72, 0.84, 1);
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogStart = 250;
  scene.fogEnd = 900;
  scene.fogColor = new Color3(0.62, 0.72, 0.84);
  const hemi = new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.65;
  hemi.groundColor = new Color3(0.35, 0.38, 0.45);
  const sun = new DirectionalLight("sun", new Vector3(-0.4, -1, 0.5), scene);
  sun.intensity = 0.55;

  const settings = loadSettings();
  const wanted = params.get("d") as DisciplineId | null;
  const ses = new Session(wanted && DISCIPLINES.includes(wanted) ? wanted : settings.discipline);
  const rig = new CameraRig(scene);
  const hud = new Hud(ui);
  const kb = new Keyboard();
  const touch = new Touch(window);
  const gyro = new Gyro();
  const com = new Com(kb, touch, gyro);
  const touchUi = isTouchDevice();
  rig.calm = settings.calm;
  gyro.sensitivity = settings.sensitivity;

  // Q4: tilt is the default on phones; iOS needs a tap on the tilt button to grant permission.
  com.setMode(settings.control ?? (touchUi && Gyro.supported() ? "tilt" : "touch"));
  if (com.mode === "tilt" && !gyro.needsPermission()) void gyro.enable();

  // Both tracks share the scene; each is built on first use and only one is enabled.
  const tracks = new Map<string, AbstractMesh[]>();
  function showTrack(): void {
    const id = ses.frame.recipe.id;
    if (!tracks.has(id)) {
      const n = scene.meshes.length;
      if (isSled(ses.discipline)) buildTrough(scene, ses.frame, ses.run.sFin);
      else buildPiste(scene, ses.frame, ses.gates, ses.run.sFin);
      tracks.set(id, scene.meshes.slice(n));
    }
    for (const [k, meshes] of tracks) for (const m of meshes) m.setEnabled(k === id);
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
  showTrack();

  let paused = false;
  let acc = 0;
  let readyAt = performance.now();

  function restart(): void {
    ses.reset();
    kb.reset();
    hud.resetRun();
    acc = 0;
    paused = false;
    readyAt = performance.now();
  }

  function setDiscipline(d: DisciplineId): void {
    ses.discipline = d;
    settings.discipline = d;
    saveSettings(settings);
    restart();
    showTrack();
    onDiscipline();
  }
  let onDiscipline = () => {};

  function go(): void {
    if (ses.phase !== "READY") return;
    if (com.mode === "tilt" && gyro.live) gyro.calibrate();
    ses.start();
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

  kb.on("KeyR", restart);
  kb.on("KeyC", () => {
    rig.calm = !rig.calm;
    settings.calm = rig.calm;
    saveSettings(settings);
  });
  kb.on("Escape", () => (paused = !paused));
  kb.on("KeyM", () => {
    ses.mode = ses.mode === "manual" ? "assisted" : "manual";
    restart();
  });
  DISCIPLINES.forEach((d, i) => kb.on(`Digit${i + 1}`, () => setDiscipline(d)));
  kb.on("Space", go);
  touch.onRestart = restart;
  touch.onTap = () => {
    // a short delay keeps the tap that closed a result screen from starting the next run
    if (touchUi) tryLandscapeLock();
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
    } else if (act === "again") restart();
    else if (act === "mode") {
      ses.mode = ses.mode === "manual" ? "assisted" : "manual";
      restart();
    } else if (act.startsWith("disc-")) setDiscipline(act.slice(5) as DisciplineId);
    else if (act === "ctl-tilt") setControl("tilt");
    else if (act === "ctl-touch") setControl("touch");
    else if (act.startsWith("sens-")) {
      gyro.sensitivity = act.slice(5) as Sensitivity;
      settings.sensitivity = gyro.sensitivity;
      saveSettings(settings);
    }
  });

  if (import.meta.env.DEV || params.has("debug")) {
    void import("./game/debugPanel").then((m) => (onDiscipline = m.openDebugPanel(ses, restart, setDiscipline)));
  }

  // ?debug hook for npm run shots: the reference rider drives to s, then the picture freezes
  let frozen = false;
  if (params.has("debug")) {
    (window as unknown as { sjezdSeek: (s: number) => void }).sjezdSeek = (s) => {
      restart();
      ses.start();
      while (ses.phase === "RUN" && ses.cur.s < s) ses.step(ses.run.bot());
      frozen = true;
    };
  }

  let fpsAcc = 0, fpsN = 0;
  engine.runRenderLoop(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.1);
    fpsAcc += dt;
    fpsN++;
    if (fpsAcc > 0.5) {
      hud.fps = fpsN / fpsAcc;
      fpsAcc = 0;
      fpsN = 0;
    }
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
    const alpha = Math.min(1, acc / DT);
    const pose = lerpPose(ses.prev, ses.cur, alpha);
    const d = ses.discipline;
    if (isSled(d)) rig.updateSled(ses.frame, pose, d);
    else rig.update(ses.frame, pose);
    const gp = lerpPose(ses.ghostPrev, ses.ghostCur, alpha);
    const size = GHOST_SIZE[d];
    const gs = surfaceOf(ses.frame, gp, isSled(d));
    ghost.scaling.set(size[0], size[1], size[2]);
    ghost.position = gs.pos.add(gs.up.scale(size[1] / 2));
    Quaternion.FromLookDirectionLHToRef(gs.b.f, gs.up, ghost.rotationQuaternion!);
    // fade the ghost out when it is close to the eye, so it never blocks the view
    const dist = Vector3.Distance(ghost.position, rig.cam.position);
    ghostMat.alpha = 0.35 * Math.max(0, Math.min(1, (dist - 2) / 6));
    ghost.isVisible = ses.phase !== "READY" && ghostMat.alpha > 0.01;
    const ctx: UiContext = {
      touchUi, control: com.mode, tiltLive: gyro.live, tiltDenied: gyro.denied,
      sensitivity: gyro.sensitivity, paused, calm: rig.calm,
    };
    hud.update(ses, com.last.cx, com.last.cy, ctx, com.mode === "touch" ? touch.stick : null);
    scene.render();
  });

  initStage(document.getElementById("stage") as HTMLElement, () => engine.resize());
}
