// npm run sim -- --discipline bob --scenario bot   -> JSON result
import { ALL_SCENARIOS } from "../src/sim/scenarios";

const args = process.argv.slice(2);
const arg = (k: string, d: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const discipline = arg("discipline", "sjezd");
const scenario = arg("scenario", "bot");
const name = scenario === "bot" ? discipline : scenario.startsWith(discipline) ? scenario : `${discipline}_${scenario}`;
const sc = ALL_SCENARIOS.find((x) => x.name === name);
if (!sc) {
  console.error(`unknown scenario ${name}; known: ${ALL_SCENARIOS.map((x) => x.name).join(", ")}`);
  process.exit(2);
}
console.log(JSON.stringify(sc.run().result, null, 1));
