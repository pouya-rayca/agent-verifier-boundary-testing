# Can the evaluation team stop on a bad night?

Suppose a verifier flags resource violations on a stream of completed agent runs. A team wants an alarm if the failure rate exceeds 5%. An analyst checks after every run and stops at the first significant result. How often would the analyst stop even if the agent stayed at exactly 5%?

[Exact results](results.json) · [Decision rules](evidence.mjs) · [Study implementation](study.mjs) · [Enumeration tests](evidence.test.mjs)

## Reproduction

Use Node.js 22 or later from the repository root. No package installation is required.

```sh
node --test monitoring/*.test.mjs
node monitoring/study.mjs
node monitoring/study.mjs monitoring/episodes.json
```

The example accepts an ordered JSON array under `episodes` and emits one record per observation. Give every complete episode a unique ID and one boolean failure flag. An episode with several broken budgets counts once. The existing [first-hit engine](../engines/main.go) operates within one trace. Here, the observation unit is the whole trace.

## Exact crossing probabilities

All scenarios stop after 400 runs at the latest. The final-only method computes an upper binomial tail once. Repeated testing uses the same tail after every observation. The mixture uses four prespecified alternative probabilities of 6.5%, 8%, 12% and 20%.

| Conditional failure process | Final only | Repeated | Mixture | Mean runs until alarm or end, mixture |
|---|---:|---:|---:|---:|
| 5% throughout | 4.80% | 25.28% | 2.44% | 392.8 |
| Adaptive 4–5% | 0.50% | 14.15% | 0.66% | 397.7 |
| 10% throughout | 98.51% | 99.38% | 91.46% | 170.8 |
| 5% for 200 runs, then 15% | 98.61% | 98.84% | 87.93% | 318.6 |

In the adaptive case the next failure probability is 4% whenever failures so far reach at least 5% of the number observed, otherwise 5%. The final two rows illustrate a cost of continuous monitoring. The mixture can stop early, yet it detects fewer regressions by the deadline than a single planned test.

## Why the mixture works

Fix the rate cap p and an alternative q above p. A failure multiplies evidence by q/p. A success multiplies it by (1−q)/(1−p). Under the null, the conditional failure probability r after any observed history is at most p. The expected multiplier is

```text
r q/p + (1−r) (1−q)/(1−p) = 1 + (r−p)(q−p)/(p(1−p)) ≤ 1
```

Each product begins at one. Their equal-weight average remains a nonnegative supermartingale, so Ville's inequality bounds the probability of ever reaching 1/α by α. The code keeps log evidence and reports the reciprocal of the running peak, capped at one. For the broader framework see [Howard, Ramdas, McAuliffe and Sekhon](https://arxiv.org/abs/1808.03204).

## Computing the table without Monte Carlo

```mermaid
flowchart LR
  A[Unstopped mass at n and k] -->|Success| B[n plus 1 and k]
  A -->|Failure| C[n plus 1 and k plus 1]
  B --> D{At boundary?}
  C --> D
  D -->|Yes| E[First alarm mass]
  D -->|No| F[Next live frontier]
```

Only the current count and elapsed time affect the modeled transition law. Propagating the surviving mass costs quadratic time and linear space. Summing that mass just before each step gives expected sample size. The tests independently enumerate all 1,024 binary paths at horizon ten. Larger studies use floating-point arithmetic and check total mass.

## Where the interpretation fails

The cap must hold conditionally after every history. A population average of 5% across highly correlated task families alone is insufficient. Fix the alternatives and outcome rule before looking at failures. Selecting the worst subgroup after inspection, silently resetting the evidence after a good stretch or omitting slow evaluations changes the test. An absence of alarms does not certify a reliable grader.
