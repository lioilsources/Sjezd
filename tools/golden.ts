// npm run golden: compare the TS core with plans/ref/sjezd_golden.json.
import { compareAll } from "../tests/goldenCompare";

const rows = compareAll();
let bad = 0;
for (const r of rows) {
  const ok = r.errors.length === 0;
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${r.name.padEnd(26)} ${r.summary}${ok ? "" : "\n     " + r.errors.join("\n     ")}`);
}
console.log(bad === 0 ? `all ${rows.length} runs within tolerance` : `${bad} of ${rows.length} runs out of tolerance`);
process.exit(bad === 0 ? 0 : 1);
