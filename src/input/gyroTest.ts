// ?gyrotest: tilt debug page with the centre-of-mass dot and raw numbers (plan ch. 10.1).
import { t } from "../i18n";
import { Gyro, rollPitch } from "./gyro";

export function runGyroTest(root: HTMLElement): void {
  const gyro = new Gyro();
  root.style.pointerEvents = "auto";
  root.innerHTML = `<div class="gt"><h2>${t("gyrotest.title")}</h2><p class="dim">${t("gyrotest.hint")}</p>
    <p><button data-act="enable">${t("ctl.tilt")}</button> <button data-act="cal">${t("btn.recal")}</button></p>
    <div class="gt-ring"><div class="gt-dot"></div></div><pre class="gt-num"></pre></div>`;
  const dot = root.querySelector(".gt-dot") as HTMLElement;
  const num = root.querySelector(".gt-num") as HTMLElement;
  let raw = { beta: 0, gamma: 0 };
  window.addEventListener("deviceorientation", (e) => (raw = { beta: e.beta ?? 0, gamma: e.gamma ?? 0 }));
  root.addEventListener("click", (e) => {
    const act = (e.target as HTMLElement).closest("button")?.dataset.act;
    if (act === "enable") void gyro.enable();
    if (act === "cal") gyro.calibrate();
  });
  const R = 100;
  const tick = () => {
    const cx = gyro.cx(), cy = gyro.cy();
    dot.style.left = `${R + cx * (R - 10) - 10}px`;
    dot.style.top = `${R - cy * (R - 10) - 10}px`;
    const angle = screen.orientation?.angle ?? 0;
    const rp = rollPitch(raw.beta, raw.gamma, angle);
    const deg = (x: number) => ((x * 180) / Math.PI).toFixed(1).padStart(6);
    num.textContent =
      `roll  ${deg(gyro.roll)}°   (0: ${deg(gyro.roll0)}°)\n` +
      `pitch ${deg(gyro.pitch)}°   (0: ${deg(gyro.pitch0)}°)\n` +
      `cx ${cx.toFixed(2).padStart(6)}   cy ${cy.toFixed(2).padStart(6)}\n` +
      `beta ${raw.beta.toFixed(1)}  gamma ${raw.gamma.toFixed(1)}  angle ${angle}\n` +
      `raw roll ${deg(rp.roll)}°  raw pitch ${deg(rp.pitch)}°\n` +
      `enabled ${gyro.enabled}  samples ${gyro.samples}`;
    requestAnimationFrame(tick);
  };
  tick();
}
