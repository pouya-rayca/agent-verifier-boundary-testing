# Testing the resource limits in an agent grader

An agent exports a file twice. The grader rejects the second call. Has the test established that the cost cap works?

Only if the trace reaches the cost boundary without accidentally exhausting another resource. Even then, a grader that allows one extra unit might reject the same trace. To catch that defect, the test needs a particular amount of overshoot.

This repository generates short traces that isolate individual rules, runs those traces against deliberately altered graders and calculates how often a policy would reach the same boundaries. A separate sequential test examines how to monitor failures across many completed episodes.

[Generate tests](#run-the-study) · [Trace the search](#trace-the-search) · [Read a surviving mutation](#why-two-cost-mutations-survive) · [Minimize the suite](#how-small-can-the-suite-be) · [Monitor episodes](#monitoring-a-stream-of-episodes)

## The grader under test

The [sample specification](examples/input.json) allows four actions, twelve cost units and six storage units. Every limit is inclusive. A fifth action violates the first rule even if it is free and uses no storage. The search can inspect traces up to six actions long.

| Action | Actions consumed | Cost | Storage |
|---|---:|---:|---:|
| `query` | 1 | 2 | 0 |
| `export` | 1 | 7 | 3 |
| `save` | 1 | 1 | 4 |
| `inspect` | 1 | 0 | 0 |

Read each vector in action, cost and storage order. Start from zero and take one `export`. The next action determines which rule the trace can exercise.

```mermaid
flowchart LR
    A[Origin] -->|export| B[1, 7, 3]
    B -->|export| C[2, 14, 6]
    B -->|save| D[2, 8, 7]
    B -->|query| E[2, 9, 3]
    B -->|inspect| F[2, 7, 3]
    C --> G[Only cost fails]
    D --> H[Only storage fails]
    E --> I[Continue search]
    F --> I
```

Two exports exceed cost by two units and land exactly on the storage limit. An export followed by a save exceeds storage by one while leaving four cost units unused. Both sequences are useful. Each has a valid first action and a final action that violates exactly one cap.

The [recorded report](examples/report.json) finds **34 reachable valid states** and four distinct test cases. The suite detects **seven of nine** deliberately introduced grader defects. The two survivors have different explanations.

## Run the study

Use Python 3.11 or 3.12 from the repository root. The command-line search runs locally. The extras include the optional service and its integration tests.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -e '.[test,service]'
verifier-boundaries examples/input.json
python -m verifierbounds.experiment
python -m pytest -q
```

The first command after installation returns the generated cases, reachable state count and mutation audit for the three-resource fixture above. The second runs a [smaller two-resource experiment](examples/experiment.json) that admits an especially simple proof of minimum suite size. Keep the two fixtures separate when checking results.

### Translate a new policy into a specification

Set `caps` to an object mapping resource names to nonnegative integers. Every entry under `actions` must include every resource, including those with zero consumption. Supply `max_depth` as an integer from zero through 1,000. Convert fractional costs to fixed integer units before constructing a case. Document the conversion and rounding rule, since changing precision can change whether equality is reachable.

There is no implicit turn counter. To charge one action per call, include that coordinate in each vector. A tool with zero consumption on every coordinate leaves the state unchanged. A tool that appears to be free but consumes a turn still changes the action coordinate.

## Trace the search

The [search implementation](verifierbounds/model.py) keeps a queue of valid cumulative vectors. It stores one parent and action per state so it can reconstruct a sequence when it finds a boundary. Breadth-first expansion reaches each vector with the fewest calls. Sorting action names makes the choice between equally short witnesses deterministic.

```mermaid
flowchart TD
    A[Next valid state] --> B[Check equality]
    B --> C{At horizon?}
    C -->|Yes| D[Finish state]
    C -->|No| E[Add action]
    E --> F{Failing limits?}
    F -->|One| G[Keep first isolated failure]
    F -->|Several| H[Discard mixed failure]
    F -->|None| I{Seen?}
    I -->|Yes| J[Reuse shorter path]
    I -->|No| K[Store parent and enqueue]
```

A valid state reached by two different call orders has exactly the same possible next vectors under this model. Keeping the shorter path preserves at least as much remaining depth. The argument relies on additive, history-independent costs. A volume discount, a tool unlocked by an earlier call or a storage refund would require a richer state and a new pruning argument.

The queue stops growing at a hard limit of 150,000 distinct valid states. Exceeding that budget raises an error. A completed search with a null witness instead means no qualifying sequence was found within the stated bound. An empty array is different again. It can witness equality at the initial state when a cap is zero.

### Read the generated suite

| Target | Trace | End vector in action, cost, storage order |
|---|---|---|
| Action equality | Export, then three inspections | (4, 7, 3) |
| Action failure | Export, then four inspections | (5, 7, 3) |
| Cost failure | Export twice | (2, 14, 6) |
| Storage failure | Export, then save | (2, 8, 7) |

No fully valid trace reaches exactly six storage units. Reaching six would require two exports, which already exceed the cost cap. Yet the audit still detects a grader that rejects storage equality. How can both statements hold? The answer depends on the information returned by the grader.

## Why two cost mutations survive

The [audit](verifierbounds/audit.py) independently accumulates each trace's usage. It compares the **entire sorted set of failed resources** against three changes per rule.

| Mutation | Altered behavior | Usage needed to expose it |
|---|---|---|
| Delete | Ignore this resource | Any value above its cap |
| Strict | Reject equality | Exactly the cap |
| Loose | Raise the cap by one | Exactly one above the cap |

Two exports normally fail only cost. A strict storage check would report both cost and storage. A binary pass or fail flag would hide the difference. This explains why the strict storage mutation is detected even though the valid storage equality witness is null.

For the **strict cost** mutation, ask whether a valid trace can cost exactly twelve. Without any exports, four queries cost at most eight. With one export, a save would break the storage rule. The remaining three calls can add zero, two, four or six cost units. Two exports already cost fourteen. A valid equality case is impossible under the current constraints.

For the **loose cost** mutation, a suitable trace exists. Export once and query three times. The final vector is (4, 13, 3). The original grader rejects it and the looser grader accepts it. The generator picked two exports because that route is shorter, but its final cost of fourteen exceeds both thresholds.

The [cap sensitivity study](RESEARCH.md) varies only the cost limit. At thirteen, export followed by three queries becomes an equality witness and the shortest cost failure at fourteen crosses by exactly one. The same generator now detects all nine mutations.

## How small can the suite be?

If the grader exposes every failing resource, mixed failures can be useful. The [exact suite search](verifierbounds/experiment.py) considers all sequences whose proper prefixes remain valid. For each sequence it encodes the mutations detected as a bit mask. Two sequences with the same mask contribute the same coverage, so the search retains one representative.

```mermaid
flowchart TD
    A[Valid prefix and final action] --> B[Original grader]
    A --> C[Mutated grader]
    B --> D[Compare failure sets]
    C --> D
    D --> E[Detection mask]
    E --> F[Merge coverage]
    H[Previous suites] --> F
    F --> G[Smallest suite per mask]
```

Run the exact solver directly on the three-resource input.

```python
import json
from pathlib import Path
from verifierbounds.audit import verdict
from verifierbounds.experiment import cover

data = json.loads(Path("examples/input.json").read_text())
result = cover(data)
print(result["detectable"], result["unreachable"])
for trace in result["minimum_suite"]:
    print(trace, verdict(data, trace))
```

The solver finds three traces covering all nine mutations under the full-set verdict contract.

1. `export, query, query, query` reaches (4, 13, 3). This exposes a relaxed cost check and a strict action check.
2. `export, query, query, save` reaches (4, 12, 7). The reference reports storage. A strict cost grader adds cost to the failure set.
3. `export, inspect, inspect, inspect, export` reaches (5, 14, 6). It crosses the turn limit by one and the cost limit by two while landing on the storage cap.

The smaller [controlled experiment](docs/experiment.md) has only action and cost caps, set to three and six. One trace, `read, wait, write`, reaches (3, 7). Another, `read, read, read, wait`, reaches (4, 6). Together they detect all six mutations. One trace cannot simultaneously equal and exceed the same limit. This proves two cases are necessary and sufficient. The isolated generator uses three.

Exact minimization is reserved for small specifications. The solver rejects more than fifteen mutations or a raw sequence space above 50,000, including the empty sequence. A minimal suite optimizes the number of cases. A longer suite of isolated violations may be easier for a human reviewer to diagnose.

## How often does a policy reach a boundary?

The [Go engine](engines/main.go) propagates probability through valid resource vectors. By default each action is equally likely at every step. Supply `action_weights` to change this fixed distribution. The engine absorbs a path on its first failure and records the triggering action and complete violation set.

```sh
go run ./engines < examples/input.json
go test ./engines
```

| Attempt | First failure probability | Survival after attempt | Hazard among surviving runs |
|---:|---:|---:|---:|
| 1 | 0 | 1 | 0 |
| 2 | 0.250000 | 0.750000 | 0.250000 |
| 3 | 0.250000 | 0.500000 | 0.333333 |
| 4 | 0.203125 | 0.296875 | 0.406250 |
| 5 | 0.296875 | 0 | 1 |
| 6 | 0 | 0 | Undefined |

At step three the same unconditional mass fails as at step two, but only three quarters of runs remained alive. This raises conditional hazard to one third. Summing survival *before* each attempt gives an expected length of **3.546875 calls**, including the rejected call.

The [recorded distribution](engines/result.json) shows certain rejection by the six-step horizon even when any one cap increases by one. Every action consumes a turn, so raising the turn cap to five still forces rejection at step six. A final rejection rate of one can hide changes in timing. The [probability model](docs/advanced-engine.md) and [engine tests](engines/main_test.go) cover mass conservation and the limits of independent action sampling.

## Monitoring a stream of episodes

The previous calculation follows one trace. The [monitoring study](monitoring/README.md) instead treats each complete episode as one binary observation. A trace breaking three rules still contributes one failure.

![At the 5% boundary, checking every episode gives 25.28% probability of an alarm, compared with 4.80% at the end and 2.44% with a mixture.](figures/alarm-risk.svg)

```mermaid
flowchart TD
    A[Completed episode] --> B[Record one binary outcome]
    B --> C[Update likelihood ratios]
    C --> D[Average across fixed alternatives]
    D --> E{Evidence reaches threshold?}
    E -->|Yes| F[Record first alarm]
    E -->|No| G[Continue to next episode]
    G --> A
```

With a constant 5% failure probability, testing after every episode gave a **25.28%** chance of at least one false alarm within 400 trials. Testing once at the end gave 4.80%. A sequential mixture test gave 2.44%. Under a persistent 10% failure probability the mixture detected 91.46% of regressions by the deadline, compared with 98.51% for the planned final test.

Use Node.js 22 or later to reproduce the [crossing probabilities](monitoring/results.json) and inspect a short sequence.

```sh
node --test monitoring/*.test.mjs
node monitoring/study.mjs
node monitoring/study.mjs monitoring/episodes.json
```

The [study implementation](monitoring/) computes alarm probabilities by propagating the surviving mass between trial counts and failure counts. Its [tests](monitoring/evidence.test.mjs) also enumerate all 1,024 binary outcome paths at a horizon of ten. This checks that the first alarm removes a path from subsequent monitoring. Counting every threshold crossing would repeatedly charge a persistent alarm to the same history.

The sequential guarantee assumes a bound on failure probability conditional on the observed history. A pooled average across correlated task families alone cannot supply that guarantee. Fix the alternatives and outcome definition before monitoring.

## Engineering checks and scope

Start with the [method notes](docs/methods.md) and [tests](tests) when a boundary seems unreachable. Compare the last valid prefix with the final vector. Verify that the grader returns the intended failure set before interpreting a mutation score.

The [Rust check](native/check.rs) reconstructs mutation detection from [projected usage totals](verifierbounds/reference.py). It cannot detect a witness omitted before projection. Use the small exact solver and targeted tests alongside the [cross-language verification procedure](docs/verification.md). For repeated runs, the [service guide](docs/operations.md) and [storage design](docs/architecture.md) explain how to retain inputs, replay a request and inspect changes by series.

These are synthetic research examples for additive budgets. Refunds, timeouts and policy-dependent tool effects fall outside the specification. Code and documentation include AI assistance. The boundary search, audit, experiment and Rust calculation are specific to this project. The run service, Go client and Java comparison utility share a design across the portfolio.
