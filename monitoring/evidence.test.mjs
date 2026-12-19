import test from "node:test";
import assert from "node:assert/strict";
import { evidenceRule, crossingLaw, pointwiseRule, monitor } from "./evidence.mjs";

const config = { cap: 0.1, alpha: 0.05, alternatives: [0.2, 0.4] };
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-12 * Math.max(1, Math.abs(y)), x + " vs " + y);

test("mixture agrees with a direct average of likelihood ratios", () => {
  const { logEvidence } = evidenceRule(config);
  for (let n = 0; n <= 14; n++) {
    for (let k = 0; k <= n; k++) {
      const expected = (2 ** k * (8/9) ** (n-k) + 4 ** k * (6/9) ** (n-k)) / 2;
      close(Math.exp(logEvidence(n, k)), expected);
    }
  }
  assert.ok(Number.isFinite(logEvidence(100000, 90000)));
});

test("conditional expectation at the cap is current evidence", () => {
  const { logEvidence } = evidenceRule(config);
  const e = (n, k) => Math.exp(logEvidence(n, k));
  for (let k = 0; k <= 6; k++) {
    close(e(6, k), 0.9 * e(7, k) + 0.1 * e(7, k + 1));
    assert.ok(0.95 * e(7, k) + 0.05 * e(7, k + 1) <= e(6, k));
  }
});

test("independent full path enumeration recovers the first alarm distribution", () => {
  const rate = (n, k) => (k === 0 ? 0.1 : 0.2 + n / 30);
  const { reject } = evidenceRule(config);
  const law = crossingLaw(10, rate, reject);
  const hits = Array(10).fill(0);
  let cost = 0;
  for (let bits = 0; bits < 1024; bits++) {
    let mass = 1, k = 0, alarm;
    for (let t = 1; t <= 10; t++) {
      const failed = (bits >> (t - 1)) & 1;
      const p = rate(t, k);
      mass *= failed ? p : 1 - p;
      k += failed;
      if (!alarm && reject(t, k)) alarm = t;
    }
    if (alarm) hits[alarm - 1] += mass;
    cost += (alarm ?? 10) * mass;
  }
  law.firstHit.forEach((v, i) => close(v, hits[i]));
  close(cost, law.expectedTrials);
});

test("fixed count tail includes equality at an exact dyadic threshold", () => {
  const reject = pointwiseRule(0.5, 0.125, 3);
  assert.equal(reject(2, 2), false);
  assert.equal(reject(3, 3), true);
  assert.equal(reject(3, 2), false);
});

test("stopping after each fixed-time test inflates error", () => {
  const rule = pointwiseRule(0.1, 0.05, 200);
  const law = fn => crossingLaw(200, () => 0.1, fn).alarmProbability;
  assert.ok(law(rule) > 0.15);
  assert.ok(law((n, k) => n === 200 && rule(n, k)) <= 0.05);
  assert.ok(law(evidenceRule(config).reject) <= 0.05);
});

test("an alarm survives later successful episodes", () => {
  const input = Array.from({ length: 60 }, (_, i) => ({ id: String(i), failed: i < 4 }));
  const rows = [...monitor(input, config)];
  assert.equal(rows.at(-1).firstAlarm, 3);
  assert.equal(rows.at(-1).anytimeP, rows[3].anytimeP);
  assert.ok(rows.at(-1).logE < 0);
});

test("invalid inputs cannot enter the evidence process", () => {
  const row = { id: "x", failed: true };
  for (const episodes of [[row, row], [{...row, failed: 1}], [{...row, id:""}]]) {
    assert.throws(() => [...monitor(episodes, config)]);
  }
  for (const q of [[], [0.1], [1], [NaN]]) {
    assert.throws(() => evidenceRule({...config, alternatives: q}));
  }
  assert.throws(() => crossingLaw(1, () => NaN, () => false));
  assert.throws(() => evidenceRule(config).logEvidence(1, 2));
});

test("deterministic endpoints preserve probability and stopping cost", () => {
  for (const p of [0, 1]) {
    const law = crossingLaw(8, () => p, (_, k) => k >= 3);
    close(law.alarmProbability, p);
    close(law.expectedTrials, p ? 3 : 8);
  }
});
