// Audio context, countdown and event tones (plan ch. 12). The ride layers are in layers.ts.
import { SOUND } from "../data/feel";

let ctx: AudioContext | null = null;
export let soundOn = true;

export function setSound(on: boolean): void {
  soundOn = on;
}

/** Create or resume the audio context; call from a user gesture (iOS). */
export function unlockAudio(): void {
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

/** The context once a gesture has unlocked it, else null. */
export function audio(): AudioContext | null {
  return ctx && ctx.state !== "closed" ? ctx : null;
}

export function tone(freq: number, dur: number, gain = 0.18): void {
  if (!soundOn || !ctx) return;
  const t0 = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = "sine";
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
  g.gain.setValueAtTime(gain, t0 + dur - 0.03);
  g.gain.linearRampToValueAtTime(0, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export const beep = () => tone(SOUND.beepHz, 0.12);
export const goTone = () => tone(SOUND.goHz, 0.45);
export const gateTone = () => tone(SOUND.gateHz, 0.05, 0.08);
export const splitTone = (green: boolean) => tone(green ? SOUND.splitGreenHz : SOUND.splitRedHz, 0.18, 0.14);
export function finishTone(): void {
  SOUND.finishHz.forEach((f, i) => setTimeout(() => tone(f, i === 2 ? 0.5 : 0.14, 0.16), i * 130));
}
