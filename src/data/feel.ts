// Feel tuning (plan ch. 11, 12): camera shake and jolts, first-person body, particles, sound layers.
// The single source for these constants; none of them touches the simulation.
import type { DisciplineId } from "./disciplines";

/** Camera shake: amplitude = shake * v * roughness [m], frequency 18-35 Hz with v. */
export const SHAKE = Object.freeze({
  /** Amplitude per m/s before roughness [m / (m/s)]. */
  perV: 0.00022,
  /** Surface roughness per discipline (ice is smoother than snow, the lying sleds feel more of it). */
  rough: { sjezd: 1.0, bob: 0.45, skeleton: 0.8, sane: 0.65 } as Record<DisciplineId, number>,
  /** Rougher feel on piste ice plates (grip < 1). */
  iceRough: 0.6,
  fMin: 18,
  fMax: 35,
  /** Angular part of the shake [rad per m of amplitude]. */
  angPerM: 1.4,
});

/** Ski: compression above 1.5 G lowers the eye up to 8 cm (plan ch. 11). */
export const COMPRESSION = Object.freeze({ fromG: 1.5, fullG: 3.0, maxDrop: 0.08, tau: 0.08 });

/** Trough: a wall touch jolts the camera sideways and blurs the screen edges briefly. */
export const JOLT = Object.freeze({
  /** Sideways offset per m/s of wall speed [m], capped. */
  perV: 0.025,
  max: 0.07,
  /** Decay time [s] and wobble frequency [Hz]. */
  decay: 0.22,
  freq: 9,
  /** Edge blur flash length [s] and peak opacity per m/s. */
  blurT: 0.25,
  blurPerV: 0.35,
});

/** Particles: snow spray (piste skid, brake) and ice chips (wall touch, stabilisation). */
export const PARTICLES = Object.freeze({
  /** Spray particles per second per (skid * m/s); brake adds per (brake * m/s). */
  sprayPerSkidV: 70,
  sprayPerBrakeV: 40,
  sprayMax: 900,
  /** Ice chips per wall touch per m/s, and per second while stabilising. */
  chipsPerHitV: 90,
  chipsStab: 160,
  capacity: 1500,
});

/** Sound layers (plan ch. 12). Gains are linear, 1 = full scale before the master. */
export const SOUND = Object.freeze({
  master: 0.55,
  /** Speed that gives each layer its full gain [m/s]. */
  vRef: 40,
  wind: { gain: 0.32, f0: 300, fPerV: 28, q: 0.9, aeroDb: -4, airBoost: 1.6 },
  snow: { gain: 0.28, cutoff: 500 },
  edges: { gain: 0.22, fLo: 2000, fHi: 6000, aLatRef: 15, skidMul: 2 },
  blades: { gain: 0.3, f0: 120, fPerV: 6, rattleHz: 32, rattleDepthPerG: 0.25 },
  hit: { gain: 0.6, thumpHz: 60, perV: 0.35 },
  /** Countdown: 800 Hz x3, then 1200 Hz (plan ch. 12). */
  beepHz: 800,
  goHz: 1200,
  gateHz: 1500,
  splitGreenHz: 1760,
  splitRedHz: 520,
  finishHz: [1047, 1319, 1568],
  /** Smoothing of the layer controls [s]. */
  tau: 0.05,
});
