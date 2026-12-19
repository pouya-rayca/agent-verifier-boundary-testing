import { readFileSync } from "node:fs";
import { evidenceRule, crossingLaw, pointwiseRule, monitor } from "./evidence.mjs";

const config = { cap: 0.05, alpha: 0.05, alternatives: [0.065, 0.08, 0.12, 0.2] };
if (process.argv[2]) {
  const input = JSON.parse(readFileSync(process.argv[2], "utf8"));
  for (const row of monitor(input.episodes, input.configuration)) console.log(JSON.stringify(row));
} else {
  const horizon = 400;
  const pointwise = pointwiseRule(config.cap, config.alpha, horizon);
  const methods = {
    finalOnly: (n, k) => n === horizon && pointwise(n, k),
    repeated: pointwise,
    mixture: evidenceRule(config).reject
  };
  const scenarios = {
    boundary: () => config.cap,
    adaptiveNull: (n, k) => k >= (n - 1) * config.cap ? 0.04 : config.cap,
    persistent: () => 0.10,
    late: n => n <= 200 ? config.cap : 0.15
  };
  const results = [];
  for (const [scenario, probability] of Object.entries(scenarios)) {
    for (const [method, reject] of Object.entries(methods)) {
      const { alarmProbability, expectedTrials } = crossingLaw(horizon, probability, reject);
      results.push({ scenario, method, alarmProbability, expectedTrials });
    }
  }
  console.log(JSON.stringify({ horizon, config, results }, null, 2));
}
