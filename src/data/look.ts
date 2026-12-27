// Look tuning (plan ch. 13): colours, densities and performance budgets for the scenery.
// The single source for these values; the simulation never reads them.

export type RGB = readonly [number, number, number];

export const SKY = Object.freeze({
  zenith: [0.25, 0.45, 0.75] as RGB,
  horizon: [0.78, 0.86, 0.94] as RGB,
  fog: [0.8, 0.87, 0.94] as RGB,
  fogStart: 220,
  fogEnd: 1100,
  /** Mountain panorama cylinder radius [m] and height [m]; the ranges fill its top half. */
  ridgeR: 1800,
  ridgeH: 900,
});

export const SNOW = Object.freeze({
  base: [0.96, 0.97, 1.0] as RGB,
  shade: [0.8, 0.85, 0.93] as RGB,
  ice: [0.78, 0.87, 0.98] as RGB,
  deep: [0.93, 0.95, 0.99] as RGB,
  line: [0.15, 0.35, 0.85] as RGB,
  /** Lateral vertices of a piste slice (plan: 33) and slice length [m]. */
  across: 33,
  slice: 2,
  /** Slope outside the groomed edge: rise over 15 m, then noise amplitude [m]. */
  rise: 3,
  riseOver: 15,
  noiseAmp: 4,
  side: 40,
});

export const PISTE = Object.freeze({
  netGap: 4,
  netH: 1.6,
  netPost: 5,
  netColor: [1.0, 0.42, 0.05] as RGB,
  gateRed: [0.86, 0.12, 0.1] as RGB,
  gateBlue: [0.1, 0.26, 0.86] as RGB,
  /** Trees: first row distance behind the net [m], spacing along s [m] (normal, forest). */
  treeMin: 6,
  treeStep: 9,
  treeStepForest: 3.5,
  forest: ["Lesni roura"] as readonly string[],
  spruce: [0.12, 0.3, 0.2] as RGB,
  spruceSnow: [0.86, 0.9, 0.95] as RGB,
  trunk: [0.3, 0.2, 0.13] as RGB,
});

export const ICE = Object.freeze({
  base: [0.82, 0.9, 0.98] as RGB,
  wall: [0.7, 0.8, 0.92] as RGB,
  stripe: [0.7, 0.8, 0.94] as RGB,
  concrete: [0.66, 0.67, 0.68] as RGB,
  /** Concrete shell offset [m], supports every [m], roof ribs every [m] over turns with bank > roofBank. */
  shell: 0.25,
  support: 12,
  rib: 2,
  roofBank: 0.3,
  ribColor: [0.24, 0.28, 0.34] as RGB,
  panel: [0.75, 0.85, 0.95] as RGB,
  panelAlpha: 0.35,
  lightStep: 6,
  light: [1.0, 0.95, 0.8] as RGB,
  board: 100,
  ground: [0.9, 0.93, 0.97] as RGB,
});

/** Performance (plan ch. 13.4): dynamic resolution limits. */
export const PERF = Object.freeze({
  window: 30,
  slowMs: 18,
  fastMs: 14,
  step: 0.1,
  maxScaling: 2.0,
});
