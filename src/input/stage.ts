// Forced landscape (plan ch. 12: landscape only). A phone with rotation lock stays in portrait,
// so the whole #stage is rotated 90° clockwise and laid out at landscape size. The player turns
// the phone left (top edge to the left), which matches screen angle 90 for tilt and touch.

const QUERY = "(orientation: portrait) and (pointer: coarse)";
const mq = typeof matchMedia === "function" ? matchMedia(QUERY) : null;

export function forcedLandscape(): boolean {
  return !!mq?.matches;
}

/** Viewport (client) coordinates -> stage coordinates. */
export function toStage(x: number, y: number): { x: number; y: number } {
  return forcedLandscape() ? { x: y, y: window.innerWidth - x } : { x, y };
}

export function stageWidth(): number {
  return forcedLandscape() ? window.innerHeight : window.innerWidth;
}

export function stageHeight(): number {
  return forcedLandscape() ? window.innerWidth : window.innerHeight;
}

/** Start action button: bottom centre of the stage (plan ch. 10.1), centre and radius in stage px. */
export function startButton(): { x: number; y: number; r: number } {
  return { x: stageWidth() / 2, y: stageHeight() - 78, r: 58 };
}

/** Size and rotate #stage for the current orientation; calls fn after every change. */
export function initStage(stage: HTMLElement, fn: () => void = () => {}): void {
  const apply = () => {
    const f = forcedLandscape();
    stage.classList.toggle("forced", f);
    stage.style.width = f ? `${window.innerHeight}px` : "";
    stage.style.height = f ? `${window.innerWidth}px` : "";
    stage.style.left = f ? `${window.innerWidth}px` : "";
    fn();
  };
  window.addEventListener("resize", apply);
  mq?.addEventListener?.("change", apply);
  apply();
}

/** Android: fullscreen + native landscape lock. Needs a user gesture; silently no-op elsewhere. */
export function tryLandscapeLock(): void {
  const el = document.documentElement as HTMLElement & { requestFullscreen?: (o?: object) => Promise<void> };
  if (document.fullscreenElement || typeof el.requestFullscreen !== "function") return;
  const orient = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  el.requestFullscreen({ navigationUI: "hide" })
    .then(() => orient?.lock?.("landscape"))
    .catch(() => {});
}
