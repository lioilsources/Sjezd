// Procedural ride sound (plan ch. 12): wind, snow glide, edges, blades on ice, wall scrape.
// Noise sources run through filters; the controls follow the simulation every frame.
import { SOUND } from "../data/feel";
import { G } from "../sim/const";
import { clamp } from "../sim/math";
import { audio, soundOn } from "./beep";

export interface SoundState {
  sled: boolean;
  /** Rider moving and the sound should play (running or outrun, not paused). */
  on: boolean;
  v: number;
  /** Tuck (piste) or aero posture (trough), 0..1. */
  post: number;
  air: boolean;
  aLat: number;
  skid: number;
  grip: number;
  aN: number;
}

type Kind = "white" | "pink" | "brown";

function noise(ctx: AudioContext, kind: Kind): AudioBuffer {
  const n = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  // a fixed LCG keeps the noise free of Math.random and the same on every start
  let seed = kind === "white" ? 1 : kind === "pink" ? 2 : 3;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = rnd();
    if (kind === "white") d[i] = w * 0.5;
    else if (kind === "pink") {
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11;
    } else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
  }
  return buf;
}

interface Layer {
  gain: GainNode;
  filter: BiquadFilterNode;
}

export class RideSound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private bufs!: Record<Kind, AudioBuffer>;
  private wind!: Layer;
  private snow!: Layer;
  private edges!: Layer;
  private blades!: Layer;
  private rattle!: GainNode;

  private init(ctx: AudioContext): void {
    this.ctx = ctx;
    this.bufs = { white: noise(ctx, "white"), pink: noise(ctx, "pink"), brown: noise(ctx, "brown") };
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.wind = this.layer("pink", "bandpass", SOUND.wind.f0, SOUND.wind.q);
    this.snow = this.layer("brown", "lowpass", SOUND.snow.cutoff, 0.7);
    this.edges = this.layer("white", "highpass", SOUND.edges.fLo, 0.7);
    this.blades = this.layer("brown", "lowpass", SOUND.blades.f0, 0.9);
    // blade rattle: a low oscillator wobbles the blade gain, deeper with more G
    const lfo = ctx.createOscillator();
    lfo.frequency.value = SOUND.blades.rattleHz;
    this.rattle = ctx.createGain();
    this.rattle.gain.value = 0;
    lfo.connect(this.rattle).connect(this.blades.gain.gain);
    lfo.start();
  }

  private layer(kind: Kind, type: BiquadFilterType, freq: number, q: number): Layer {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.bufs[kind];
    src.loop = true;
    // start each loop at a different spot so the layers do not pulse together
    src.start(0, { white: 0.3, pink: 0.9, brown: 1.4 }[kind]);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master);
    return { gain, filter };
  }

  private set(p: AudioParam, v: number): void {
    p.setTargetAtTime(v, this.ctx!.currentTime, SOUND.tau);
  }

  /** Follow the simulation; call once per rendered frame. */
  update(s: SoundState): void {
    const ctx = audio();
    if (!ctx) return;
    if (!this.ctx) this.init(ctx);
    this.set(this.master.gain, soundOn && s.on ? SOUND.master : 0);
    if (!s.on) return;
    const vr = s.v / SOUND.vRef;
    // wind: band-pass centred at 300 + 28 v, loudness ~ v^2, aero -4 dB, stronger in flight
    const w = SOUND.wind;
    const aero = Math.pow(10, (w.aeroDb * clamp(s.post, 0, 1)) / 20);
    this.set(this.wind.filter.frequency, w.f0 + w.fPerV * s.v);
    this.set(this.wind.gain.gain, w.gain * Math.min(2, vr * vr) * aero * (s.air ? w.airBoost : 1));
    if (!s.sled) {
      // snow glide ~ v, silent in flight; edges ~ |a_lat|, doubled in a skid, higher on ice
      this.set(this.snow.gain.gain, s.air ? 0 : SOUND.snow.gain * Math.min(1.5, vr));
      const e = SOUND.edges;
      const eg = s.air ? 0 : e.gain * Math.min(1.5, Math.abs(s.aLat) / e.aLatRef) * (s.skid > 0 ? e.skidMul : 1);
      this.set(this.edges.gain.gain, eg);
      this.set(this.edges.filter.frequency, s.grip < 1 ? e.fHi : e.fLo);
      this.set(this.blades.gain.gain, 0);
      this.set(this.rattle.gain, 0);
    } else {
      // blades on ice: low-pass 120 + 6 v, loudness ~ v, rattle ~ a_n
      const b = SOUND.blades;
      const bg = b.gain * Math.min(1.5, vr);
      this.set(this.blades.filter.frequency, b.f0 + b.fPerV * s.v);
      this.set(this.blades.gain.gain, bg);
      this.set(this.rattle.gain, bg * clamp((s.aN / G - 1) * b.rattleDepthPerG, 0, 0.9));
      this.set(this.snow.gain.gain, 0);
      this.set(this.edges.gain.gain, 0);
    }
  }

  /** Wall touch: a short scrape plus a 60 Hz thump, strength by the wall speed [m/s]. */
  hit(v: number): void {
    const ctx = this.ctx;
    if (!ctx || !soundOn) return;
    const h = SOUND.hit;
    const a = Math.min(1, h.perV * Math.abs(v)) * h.gain;
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.bufs.white;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1800;
    bp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(a, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(t0, 0.5, 0.15);
    const o = ctx.createOscillator();
    o.frequency.value = h.thumpHz;
    const og = ctx.createGain();
    og.gain.setValueAtTime(a * 1.4, t0);
    og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
    o.connect(og).connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + 0.2);
  }
}
