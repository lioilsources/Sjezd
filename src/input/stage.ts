// Stage geometry. The game follows the phone: portrait when held upright (Ol1n 25. 12.: "na mobilu chci
// hrat sjezd v portrait modu"), landscape when turned. Stage coordinates equal viewport coordinates.

/** Viewport (client) coordinates -> stage coordinates. */
export function toStage(x: number, y: number): { x: number; y: number } {
  return { x, y };
}

export function stageWidth(): number {
  return window.innerWidth;
}

export function stageHeight(): number {
  return window.innerHeight;
}

export function portrait(): boolean {
  return window.innerHeight > window.innerWidth;
}

/** Start action button: bottom centre of the stage (plan ch. 10.1), centre and radius in stage px. */
export function startButton(): { x: number; y: number; r: number } {
  return { x: stageWidth() / 2, y: stageHeight() - 78, r: 58 };
}

/** Marks portrait / landscape on #stage and calls fn after every resize. */
export function initStage(stage: HTMLElement, fn: () => void = () => {}): void {
  const apply = () => {
    stage.classList.toggle("portrait", portrait());
    fn();
  };
  window.addEventListener("resize", apply);
  window.addEventListener("orientationchange", apply);
  apply();
}

/** Android: fullscreen on the first tap (hides the browser bars). Silently no-op elsewhere. */
export function tryFullscreen(): void {
  const el = document.documentElement as HTMLElement & { requestFullscreen?: (o?: object) => Promise<void> };
  if (document.fullscreenElement || typeof el.requestFullscreen !== "function") return;
  el.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
}
