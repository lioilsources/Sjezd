// Sjezd M0: grey piste, keyboard, debug HUD, Coach ghost.
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { CameraRig } from "./camera/rig";
import { lerpPose, Session } from "./game/session";
import { Hud } from "./hud/hud";
import { Keyboard } from "./input/keyboard";
import { buildPiste } from "./render/pisteMesh";
import { worldAt } from "./render/world";
import { DT } from "./sim/const";

const canvas = document.getElementById("c") as HTMLCanvasElement;
const ui = document.getElementById("ui") as HTMLElement;
const engine = new Engine(canvas, true, { stencil: false, preserveDrawingBuffer: false }, true);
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

const ses = new Session();
buildPiste(scene, ses.frame, ses.gates, ses.sim.sFin);
const rig = new CameraRig(scene);
const hud = new Hud(ui);
const kb = new Keyboard();

// Coach ghost: translucent box silhouette
const ghostMat = new StandardMaterial("ghost", scene);
ghostMat.diffuseColor = new Color3(0.3, 0.9, 1.0);
ghostMat.emissiveColor = new Color3(0.1, 0.4, 0.5);
ghostMat.alpha = 0.35;
const ghost = CreateBox("ghost", { width: 0.5, height: 1.7, depth: 0.35 }, scene);
ghost.material = ghostMat;
ghost.isPickable = false;

let paused = false;
let lastCy = 0;
let acc = 0;

function restart(): void {
  ses.reset();
  kb.reset();
  hud.resetRun();
  acc = 0;
  paused = false;
}

kb.on("KeyR", restart);
kb.on("KeyC", () => (rig.calm = !rig.calm));
kb.on("Escape", () => (paused = !paused));
kb.on("KeyM", () => {
  ses.mode = ses.mode === "manual" ? "assisted" : "manual";
  restart();
});
kb.on("Space", () => ses.start());

const params = new URLSearchParams(location.search);
if (import.meta.env.DEV || params.has("debug")) {
  import("./game/debugPanel").then((m) => m.openDebugPanel(ses, restart));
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
  if (!paused) {
    acc += dt;
    let n = 0;
    while (acc >= DT && n < 8) {
      const inp = kb.sample(DT);
      lastCy = inp.cy;
      ses.step(inp);
      acc -= DT;
      n++;
    }
    if (n === 8) acc = 0;
  }
  const alpha = Math.min(1, acc / DT);
  const pose = lerpPose(ses.prev, ses.cur, alpha);
  rig.update(ses.frame, pose);
  const gp = lerpPose(ses.ghostPrev, ses.ghostCur, alpha);
  ghost.position = worldAt(ses.frame, gp.s, gp.u, gp.y + 0.85);
  ghost.rotation.y = -ses.frame.sample(gp.s).psi + gp.psi;
  ghost.isVisible = ses.phase !== "READY";
  hud.update(ses, lastCy, rig.calm, paused);
  scene.render();
});

window.addEventListener("resize", () => engine.resize());
