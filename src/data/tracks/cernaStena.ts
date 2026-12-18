// Track 1: piste "Černá stěna" (plan ch. 5, refsim SKI_RECIPE).
// W = groomed width [m], cf = cross slope [deg] (+ = falls to the right),
// grip = edge hold multiplier (<1 = ice), lip = jump edge.
import { S, T, type TrackRecipe } from "../../sim/track/recipe";

export const CERNA_STENA: TrackRecipe = {
  id: "cernaStena",
  defaults: { W: 30.0, cf: 0.0, grip: 1.0, rho: 0 },
  finish: "Dojezd",
  clock: 0,
  segs: [
    S("Start", 15, [10, 27], { W: 12 }),
    S("Startovni hang", 110, [27, 22], { W: 26 }),
    S("Plosina", 45, [22, 9], { W: 30 }),
    S("Hrana", 12, [9, 28], { W: 30, lip: true }),
    S("Dopad", 80, [28, 25], { W: 34 }),
    T("Kotel", 95, -40, [25, 9], 30, { W: 34 }),
    T("Karusel", 115, 65, [9, 14], 30, { W: 30 }),
    S("Traverz", 150, [14, 12], { W: 26, cf: 10, grip: 0.72 }),
    T("Esicko L", 90, 50, [12, 18], 30, { W: 30 }),
    T("Esicko P", 90, -50, [18, 15], 30, { W: 30 }),
    S("Lesni roura", 190, [15, 7], { W: 18 }),
    S("Cilova hrana", 14, [7, 24], { W: 24, lip: true }),
    S("Cilovy dopad", 60, [24, 22], { W: 30 }),
    T("Cilovy hang", 150, 20, [22, 16], 30, { W: 34 }),
    S("Cilova rovina", 60, [16, 11], { W: 40 }),
    S("Dojezd", 140, [11, -4], { W: 50 }),
  ],
};

/** Gates: (segment, position 0..1, centre u [m], half width [m]). */
export const SKI_GATES: [string, number, number, number][] = [
  ["Startovni hang", 0.55, 0.0, 6.0],
  ["Plosina", 0.6, 0.0, 6.0],
  ["Dopad", 0.75, -3.0, 6.0],
  ["Kotel", 0.5, 10.0, 5.5],
  ["Karusel", 0.3, -9.0, 5.5],
  ["Karusel", 0.72, -9.0, 5.5],
  ["Traverz", 0.3, -5.0, 5.0],
  ["Traverz", 0.8, -6.0, 5.0],
  ["Esicko L", 0.5, -9.5, 5.5],
  ["Esicko P", 0.5, 9.5, 5.5],
  ["Lesni roura", 0.25, 0.0, 4.5],
  ["Lesni roura", 0.8, 0.0, 4.5],
  ["Cilovy hang", 0.5, -6.0, 6.0],
  ["Cilova rovina", 0.6, 0.0, 7.0],
];
