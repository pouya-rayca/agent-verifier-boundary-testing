/** One-sided, finite-mixture evidence for a breach of a conditional rate cap. */
function probability(x) {
  return Number.isFinite(x) && x > 0 && x < 1;
}

export function evidenceRule({ cap, alpha, alternatives }) {
  if (!probability(cap) || !probability(alpha)) throw new RangeError("Invalid cap or alpha");
  if (!Array.isArray(alternatives) || !alternatives.length ||
      !alternatives.every(q => probability(q) && q > cap)) {
    throw new RangeError("Alternatives must be strictly above the cap and below one");
  }
  const weights = alternatives.map(q => [
    Math.log(q) - Math.log(cap),
    Math.log1p(-q) - Math.log1p(-cap)
  ]);
  const threshold = -Math.log(alpha);

  function logEvidence(trials, failures) {
    if (!Number.isSafeInteger(trials) || !Number.isSafeInteger(failures) ||
        failures < 0 || failures > trials) throw new RangeError("Invalid counts");
    const logs = weights.map(([bad, good]) => failures * bad + (trials - failures) * good);
    const largest = logs.reduce((a, b) => Math.max(a, b));
    const sum = logs.reduce((s, x) => s + Math.exp(x - largest), 0);
    return largest + Math.log(sum / logs.length);
  }

  return { threshold, logEvidence, reject: (n, k) => logEvidence(n, k) >= threshold };
}

/** Consume distinct evaluation episodes in the order they were observed. */
export function* monitor(episodes, configuration) {
  const { threshold, logEvidence } = evidenceRule(configuration);
  const seen = new Set();
  let failures = 0, peak = 0, firstAlarm = null;
  for (const { id, failed } of episodes) {
    if (typeof id !== "string" || !id.trim() || seen.has(id)) throw new Error("Missing or repeated ID");
    if (typeof failed !== "boolean") throw new Error("Expect a binary episode outcome");
    seen.add(id);
    failures += Number(failed);
    const logE = logEvidence(seen.size, failures);
    peak = Math.max(peak, logE);
    if (logE >= threshold && firstAlarm === null) firstAlarm = seen.size;
    yield { id, trials: seen.size, failures, logE, anytimeP: Math.exp(-peak), firstAlarm };
  }
}

/** Binomial upper tails for every sample size, with a single mutable PMF. */
export function pointwiseRule(cap, alpha, horizon) {
  if (!probability(cap) || !probability(alpha)) throw new RangeError("Invalid cap or alpha");
  checkHorizon(horizon);
  const boundary = [1], pmf = [1];
  for (let n = 1; n <= horizon; n++) {
    pmf.push(0);
    for (let k = n; k > 0; k--) pmf[k] = pmf[k] * (1 - cap) + pmf[k - 1] * cap;
    pmf[0] *= 1 - cap;
    let tail = 0, k = n;
    while (k >= 0 && tail + pmf[k] <= alpha) tail += pmf[k--];
    boundary.push(k + 1);
  }
  return (n, k) => {
    if (n > horizon) throw new RangeError("Rule evaluated past its horizon");
    return k >= boundary[n];
  };
}

function checkHorizon(horizon) {
  if (!Number.isInteger(horizon) || horizon < 1 || horizon > 5000) {
    throw new RangeError("Exact enumeration requires 1 to 5000 episodes");
  }
}

/** First crossing by a count-based rule with a specified conditional event law. */
export function crossingLaw(horizon, conditionalRate, reject) {
  checkHorizon(horizon);
  let live = [1], power = 0, expectedTrials = 0;
  const firstHit = [];
  for (let n = 1; n <= horizon; n++) {
    const next = new Float64Array(n + 1);
    for (let k = 0; k < n; k++) {
      if (live[k] === 0) continue;
      const p = conditionalRate(n, k);
      if (!Number.isFinite(p) || p < 0 || p > 1) throw new RangeError("Invalid transition rate");
      expectedTrials += live[k];
      next[k] += live[k] * (1 - p);
      next[k + 1] += live[k] * p;
    }
    let mass = 0;
    for (let k = 0; k <= n; k++) {
      if (next[k] > 0 && reject(n, k)) {
        mass += next[k];
        next[k] = 0;
      }
    }
    live = next;
    firstHit.push(mass);
    power += mass;
  }
  const remaining = live.reduce((a, b) => a + b, 0);
  if (Math.abs(power + remaining - 1) > 1e-10) throw new Error("Unbalanced probability mass");
  return { alarmProbability: power, expectedTrials, firstHit, remaining };
}
