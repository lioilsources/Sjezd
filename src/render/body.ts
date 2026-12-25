// First-person body parts (plan ch. 13.3): ski tips and, in the tuck, hands with poles; the bob's cowl;
// the skeleton helmet rim; the luge boot tips. Simple shapes from code, parented to the camera and placed
// by screen position, so they sit at the same spot in portrait and landscape.
import { Camera } from "@babylonjs/core/Cameras/camera";
import type { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import type { DisciplineId } from "../data/disciplines";
import { lerp } from "../sim/math";

/** Rendering group drawn after the world with a cleared depth buffer: parts never sink into snow or ice. */
const GROUP = 1;

interface Part {
  node: TransformNode;
  /** Screen position (-1..1) of the anchor and its depth in front of the eye [m]. */
  nx: number;
  ny: number;
  z: number;
  /** Optional screen y in the aero / tuck posture (post = 1). */
  nyPost?: number;
  /** Visible only from this posture up (tuck hands). */
  minPost?: number;
}

function mat(scene: Scene, name: string, c: Color3): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = c;
  m.emissiveColor = c.scale(0.45);
  m.specularColor = new Color3(0.15, 0.15, 0.15);
  return m;
}

export class Body {
  private parts: Record<DisciplineId, Part[]>;
  private shown: DisciplineId | null = null;

  constructor(scene: Scene, private cam: UniversalCamera) {
    scene.setRenderingAutoClearDepthStencil(GROUP, true, true, false);
    const red = mat(scene, "body-red", new Color3(0.85, 0.16, 0.2));
    const white = mat(scene, "body-white", new Color3(0.92, 0.94, 0.97));
    const dark = mat(scene, "body-dark", new Color3(0.1, 0.11, 0.16));
    const navy = mat(scene, "body-navy", new Color3(0.1, 0.2, 0.42));
    const glove = mat(scene, "body-glove", new Color3(0.14, 0.14, 0.18));
    const metal = mat(scene, "body-metal", new Color3(0.55, 0.58, 0.62));

    const box = (name: string, w: number, h: number, d: number, m: StandardMaterial, parent: TransformNode, x = 0, y = 0, z = 0): Mesh => {
      const b = CreateBox(name, { width: w, height: h, depth: d }, scene);
      b.material = m;
      b.parent = parent;
      b.position.set(x, y, z);
      b.renderingGroupId = GROUP;
      b.isPickable = false;
      return b;
    };
    const node = (name: string): TransformNode => {
      const n = new TransformNode(name, scene);
      n.parent = this.cam;
      return n;
    };

    // ski: a long plank pointing forward with a raised shovel at the tip
    const ski = (side: number): Part => {
      const n = node(`ski${side}`);
      box(`ski${side}-plank`, 0.16, 0.025, 0.5, red, n, 0, 0, 0.25);
      box(`ski${side}-stripe`, 0.05, 0.027, 0.5, white, n, 0, 0.001, 0.25);
      const tip = box(`ski${side}-tip`, 0.16, 0.025, 0.14, red, n, 0, 0.03, 0.55);
      tip.rotation.x = -0.45;
      return { node: n, nx: side * 0.2, ny: -1.0, z: 2.0 };
    };
    // tuck: glove with the pole running back past the hip
    const hand = (side: number): Part => {
      const n = node(`hand${side}`);
      const g = CreateSphere(`hand${side}-glove`, { diameter: 0.09, segments: 8 }, scene);
      g.scaling.set(1, 0.8, 1.3);
      g.material = glove;
      g.parent = n;
      g.renderingGroupId = GROUP;
      g.isPickable = false;
      const pole = box(`hand${side}-pole`, 0.015, 0.015, 0.9, metal, n, side * 0.08, -0.08, -0.3);
      pole.rotation.y = side * 0.35;
      pole.rotation.x = 0.25;
      return { node: n, nx: side * 0.7, ny: -1.4, nyPost: -0.78, z: 1.1, minPost: 0.15 };
    };
    // bob: the cowl nose in front, dark blue with a white stripe
    const cowl = (): Part => {
      const n = node("cowl");
      const shell = box("cowl-shell", 1.3, 0.2, 0.9, navy, n, 0, 0, 0.45);
      shell.rotation.x = 0.12;
      const nose = box("cowl-nose", 0.7, 0.16, 0.35, navy, n, 0, -0.02, 1.0);
      nose.rotation.x = 0.25;
      box("cowl-stripe", 0.16, 0.205, 0.9, white, n, 0, 0.005, 0.45).rotation.x = 0.12;
      return { node: n, nx: 0, ny: -0.98, z: 1.3 };
    };
    // skeleton: helmet rim across the top of the view
    const rim = (): Part => {
      const n = node("rim");
      const b = box("rim-band", 2.6, 0.07, 0.08, dark, n, 0, 0, 0);
      b.rotation.x = -0.3;
      box("rim-edge", 2.6, 0.01, 0.09, red, n, 0, -0.035, 0);
      return { node: n, nx: 0, ny: 1.02, z: 0.9 };
    };
    // luge: boot tips at the bottom centre
    const boot = (side: number): Part => {
      const n = node(`boot${side}`);
      box(`boot${side}-toe`, 0.1, 0.11, 0.3, dark, n, 0, 0, 0.15);
      box(`boot${side}-sole`, 0.11, 0.025, 0.32, red, n, 0, -0.065, 0.15);
      return { node: n, nx: side * 0.3, ny: -1.02, z: 1.0 };
    };

    this.parts = {
      sjezd: [ski(-1), ski(1), hand(-1), hand(1)],
      bob: [cowl()],
      skeleton: [rim()],
      sane: [boot(-1), boot(1)],
    };
    for (const list of Object.values(this.parts)) for (const p of list) p.node.setEnabled(false);
  }

  /** Show the parts of one discipline (null hides all) and place them for the current FOV and posture. */
  update(d: DisciplineId | null, post: number): void {
    if (d !== this.shown) {
      for (const [k, list] of Object.entries(this.parts)) for (const p of list) p.node.setEnabled(k === d);
      this.shown = d;
    }
    if (!d) return;
    const e = this.cam.getScene().getEngine();
    const aspect = e.getRenderWidth() / Math.max(1, e.getRenderHeight());
    const t = Math.tan(this.cam.fov / 2);
    const tv = this.cam.fovMode === Camera.FOVMODE_VERTICAL_FIXED ? t : t / aspect;
    const th = tv * aspect;
    // sizes and side offsets follow the shorter screen side, so portrait keeps the landscape proportions;
    // the parts keep their size on screen as the FOV breathes with speed (sized at tan = 0.6)
    const tm = Math.min(tv, th);
    const k = tm / 0.6;
    for (const p of this.parts[d]) {
      const on = p.minPost === undefined || post >= p.minPost;
      p.node.setEnabled(on);
      if (!on) continue;
      const ny = p.nyPost === undefined ? p.ny : lerp(p.ny, p.nyPost, post);
      p.node.position.set(p.nx * tm * p.z, ny * tv * p.z, p.z);
      p.node.scaling.setAll(k);
    }
  }
}
