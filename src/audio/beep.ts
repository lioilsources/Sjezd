// Countdown and start tones (plan ch. 12 comes in M4; this is only the start signal).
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

export const beep = () => tone(880, 0.12);
export const goTone = () => tone(1320, 0.45);
