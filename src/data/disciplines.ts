// Discipline parameters (plan ch. 6.2 and 8.3).
import { D2R, G } from "../sim/const";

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

/** Trough cross-profile and wall constants shared by all sleds (plan ch. 7.2, 8.2). */
export const TROUGH = Object.freeze({
  /** Half-width of the flat floor for the sled centre [m]. */
  u_f: 0.2,
  /** Wall angle at the lip [rad], slightly overhanging. */
  beta_top: 95.0 * D2R,
  /** Clear width of the trough floor [m]. */
  W: 1.4,
  e_wall: 0.35,
  c_hit: 0.015,
  c_hit_min: 0.01,
});

export interface SledBotParams {
  kp: number;
  kd: number;
  low: number;
  look: number;
}

export interface SledParams {
  m: number;
  half: number;
  mu: number;
  CdA: number;
  CdA_aero: number;
  A_steer: number;
  eta: number;
  c_lat: number;
  tau: number;
  v_flip: number;
  v_crash: number;
  /** Lean direction of the aero posture: +1 forward, -1 back. */
  aeroDir: number;
  /** Held action damps sideways motion (skeleton, luge). */
  stabilize: boolean;
  start:
    | { kind: "push"; push_a: number; push_cap: number; load_s: readonly [number, number] }
    | { kind: "pull"; pull_v: number; paddle_dv: number; paddles: number };
  bot: Readonly<SledBotParams>;
}

export type SledId = "bob" | "skeleton" | "sane";

export const SLEDS: Readonly<Record<SledId, Readonly<SledParams>>> = Object.freeze({
  bob: Object.freeze<SledParams>({
    m: 390.0, half: 0.43, mu: 0.007, CdA: 0.13, CdA_aero: 0.112,
    A_steer: 6.0, eta: 0.05, c_lat: 0.6, tau: 0.12, v_flip: 3.5, v_crash: 4.0,
    aeroDir: 1, stabilize: false,
    start: { kind: "push", push_a: 2.8, push_cap: 11.5, load_s: [38.0, 50.0] },
    bot: { kp: 0.6, kd: 0.9, low: 1.0, look: 0.45 },
  }),
  skeleton: Object.freeze<SledParams>({
    m: 118.0, half: 0.25, mu: 0.009, CdA: 0.045, CdA_aero: 0.04,
    A_steer: 2.6, eta: 0.05, c_lat: 0.8, tau: 0.25, v_flip: 3.0, v_crash: 3.2,
    aeroDir: 1, stabilize: true,
    start: { kind: "push", push_a: 3.6, push_cap: 10.8, load_s: [25.0, 35.0] },
    bot: { kp: 0.6, kd: 1.8, low: 1.0, look: 0.8 },
  }),
  sane: Object.freeze<SledParams>({
    m: 112.0, half: 0.24, mu: 0.0065, CdA: 0.036, CdA_aero: 0.03,
    A_steer: 5.0, eta: 0.04, c_lat: 0.3, tau: 0.08, v_flip: 3.0, v_crash: 3.2,
    aeroDir: -1, stabilize: true,
    start: { kind: "pull", pull_v: 6.0, paddle_dv: 0.5, paddles: 3 },
    bot: { kp: 1.1, kd: 1.3, low: 1.0, look: 0.45 },
  }),
});

export const DISCIPLINES: readonly DisciplineId[] = ["sjezd", "bob", "skeleton", "sane"];
