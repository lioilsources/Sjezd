// Sky (plan ch. 13.1): a gradient dome and a mountain panorama on a cylinder that move with the eye,
// unlit and outside the fog.
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import type { Scene } from "@babylonjs/core/scene";
import { SKY } from "../data/look";
import { mountains } from "./textures";

export function buildSky(scene: Scene): void {
  const c = (rgb: readonly number[]) => new Color3(rgb[0], rgb[1], rgb[2]);
  scene.clearColor = new Color4(SKY.horizon[0], SKY.horizon[1], SKY.horizon[2], 1);
  scene.fogMode = 3; // Scene.FOGMODE_LINEAR (the Scene class is not imported here)
  scene.fogStart = SKY.fogStart;
  scene.fogEnd = SKY.fogEnd;
  scene.fogColor = c(SKY.fog);

  const dome = CreateSphere("skyDome", { diameter: 5000, segments: 16, sideOrientation: Mesh.BACKSIDE }, scene);
  const pos = dome.getVerticesData(VertexBuffer.PositionKind)!;
  const cols: number[] = [];
  for (let i = 0; i < pos.length; i += 3) {
    const t = Math.max(0, Math.min(1, pos[i + 1] / 2500));
    const k = Math.pow(t, 0.6);
    for (let j = 0; j < 3; j++) cols.push(SKY.horizon[j] + (SKY.zenith[j] - SKY.horizon[j]) * k);
    cols.push(1);
  }
  dome.setVerticesData(VertexBuffer.ColorKind, cols);
  const dm = new StandardMaterial("skyMat", scene);
  dm.disableLighting = true;
  dm.emissiveColor = Color3.White();
  dm.fogEnabled = false;
  dm.backFaceCulling = false;
  dm.disableDepthWrite = true;
  dome.material = dm;
  dome.isPickable = false;
  dome.renderingGroupId = 0;
  dome.alphaIndex = -2;

  const ridge = CreateCylinder("ridge", { diameter: SKY.ridgeR * 2, height: SKY.ridgeH, tessellation: 72, cap: Mesh.NO_CAP, sideOrientation: Mesh.BACKSIDE }, scene);
  const rm = new StandardMaterial("ridgeMat", scene);
  rm.disableLighting = true;
  rm.emissiveTexture = mountains(scene);
  // wraps around the cylinder, but not vertically (the bottom rows would bleed into the top edge)
  rm.emissiveTexture.wrapV = 0; // Texture.CLAMP_ADDRESSMODE
  rm.opacityTexture = rm.emissiveTexture;
  // the emissive texture adds to the emissive and (unlit) diffuse colours: both black, so it shows as drawn
  rm.emissiveColor = Color3.Black();
  rm.diffuseColor = Color3.Black();
  rm.fogEnabled = false;
  rm.backFaceCulling = false;
  rm.disableDepthWrite = true;
  ridge.material = rm;
  ridge.isPickable = false;
  ridge.alphaIndex = -1;
  // the foot of the ranges (texture middle) sits just above the eye; the valley part reaches far below
  const lift = -SKY.ridgeH * 0.42;
  scene.onBeforeRenderObservable.add(() => {
    const cam = scene.activeCamera;
    if (!cam) return;
    dome.position.copyFrom(cam.globalPosition);
    ridge.position.set(cam.globalPosition.x, cam.globalPosition.y + lift, cam.globalPosition.z);
  });
}
