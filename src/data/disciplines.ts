// Discipline parameters (plan ch. 6.2; trough disciplines follow in M1).
import { G } from "../sim/const";

export interface SkiParams {
  m: number;
  mu: number;
  CdA_up: number;
  CdA_tuck: number;
  CdA_air: number;
  A_up: number;
  A_tuck: number;
  H_up: number;
  H_tuck: number;
  R_sc: number;
  phi_up: number;
  phi_tuck: number;
  k_carve: number;
  k_skid: number;
  over: number;
  rate_up: number;
  rate_tuck: number;
  t_post: number;
  a_brake: number;
  mu_off: number;
  off_margin: number;
  prejump_deg: number;
  v_imp_crash: number;
  c_land: number;
  v0: number;
  push: number;
}

export const SKI: Readonly<SkiParams> = Object.freeze({
  m: 95.0,
  mu: 0.045,
  CdA_up: 0.48,
  CdA_tuck: 0.17,
  CdA_air: 0.36,
  A_up: 2.6 * G,
  A_tuck: 1.05 * G,
  H_up: 2.2 * G,
  H_tuck: 0.9 * G,
  R_sc: 45.0,
  phi_up: 65.0,
  phi_tuck: 30.0,
  k_carve: 0.04,
  k_skid: 0.3,
  over: 1.15,
  rate_up: 3.0,
  rate_tuck: 1.8,
  t_post: 0.35,
  a_brake: 4.0,
  mu_off: 0.2,
  off_margin: 4.0,
  prejump_deg: 6.0,
  v_imp_crash: 9.0,
  c_land: 0.06,
  v0: 2.0,
  push: 0.9,
});

export type DisciplineId = "sjezd" | "bob" | "skeleton" | "sane";
