// Track 2: ice trough "Kotlina" (plan ch. 7, refsim ICE_RECIPE). Slopes in percent via P().
// rho = cross-profile radius of the banked wall [m].
import { P, S, T, type TrackRecipe } from "../../sim/track/recipe";

export const KOTLINA: TrackRecipe = {
  id: "kotlina",
  defaults: { W: 1.4, cf: 0.0, grip: 1.0, rho: 3.5 },
  finish: "Dojezd",
  clock: 15.0,
  segs: [
    S("Start", 50, P(2, 13)),
    S("R1", 30, P(13, 13)),
    T("K1", 18, -60, P(13, 13), 12, { rho: 3.0 }),
    S("R2", 20, P(13, 13)),
    T("K2", 22, 140, P(13, 12), 12, { rho: 3.0 }),
    S("R3", 30, P(12, 8)),
    T("K3 Kruh", 24, 270, P(8, 6), 18, { rho: 3.5 }),
    S("R4", 35, P(6, 12)),
    T("K4", 42, -50, P(12, 13), 20, { rho: 3.5 }),
    T("K5", 42, 50, P(13, 13), 20, { rho: 3.5 }),
    T("K6", 40, -45, P(13, 13), 20, { rho: 3.5 }),
    S("R5", 60, P(13, 14)),
    T("K7 Omega", 34, 150, P(14, 12), 24, { rho: 3.8 }),
    S("R6", 30, P(12, 12)),
    T("K8", 46, -100, P(12, 11), 26, { rho: 3.8 }),
    S("R7", 50, P(11, 9)),
    T("K9 Cilova", 42, -80, P(9, 5), 28, { rho: 3.8 }),
    S("Cilova rovina", 40, P(5, 3)),
    S("Dojezd", 130, P(3, -9)),
  ],
};
