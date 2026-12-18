// npm run sim -- --discipline sjezd --scenario bot   -> JSON result
import { runSkiScenario, SKI_SCENARIOS } from "../src/sim/scenarios";

const args = process.argv.slice(2);
const arg = (k: string, d: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const discipline = arg("discipline", "sjezd");
const scenario = arg("scenario", "bot");
if (discipline !== "sjezd") {
  console.error(`discipline ${discipline}: trough physics arrives in M1`);
  process.exit(2);
}
const name = scenario === "bot" ? "sjezd" : scenario.startsWith("sjezd") ? scenario : `sjezd_${scenario}`;
const sc = SKI_SCENARIOS.find((x) => x.name === name);
if (!sc) {
  console.error(`unknown scenario ${scenario}; known: bot, ${SKI_SCENARIOS.map((x) => x.name).join(", ")}`);
  process.exit(2);
}
console.log(JSON.stringify(runSkiScenario(sc).result, null, 1));
