# Generating isolated boundary tests for agent resource graders

A test meant to exceed the cost cap can hit the action limit first. A rejection then proves very little about the cost check. This generator tracks the full budget vector and retains the shortest sequence that isolates each rule.

[Replicate the comparison](RESEARCH.md) · [Run locally](#run-the-study) · [Methods](docs/methods.md) · [Verification](docs/verification.md) · [Service guide](docs/operations.md)

## Why does a one-unit change make a cost check easier to test?

A cap of 12 has no valid equality case in the supplied action space. Raising it to 13 produces an equality witness and increases the detected mutations from **seven to nine**. [See the sensitivity analysis →](RESEARCH.md)

## Can a grader stop at the first sign of regression?

With a constant 5% failure probability, testing after every episode gave a 25.28% chance of at least one false alarm within 400 runs. A sequential mixture test gave 2.44%. The [exact calculation](monitoring/results.json) also measures the cost in detection power.

[Sequential monitoring and optional stopping](monitoring/README.md) · [Study implementation](monitoring/)

```mermaid
flowchart LR
    A["Action cost vectors"]
    B["Breadth-first states"]
    C["One-rule violations"]
    D["Mutated graders"]
    E["Minimum suite search"]
    A --> B --> C --> D --> E
```

## Run the study

Use Python 3.11 or 3.12 from the repository root.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -e '.[test,service]'
verifier-boundaries examples/input.json
python -m verifierbounds.experiment
python -m pytest -q
```

The first command after installation reads [this input](examples/input.json) and writes a JSON report to standard output. The second runs the [controlled study](verifierbounds/experiment.py). Compare your output with the [reference report](examples/report.json) and [recorded experiment](examples/experiment.json). Minor floating-point differences can occur across numerical libraries.

## What to look for

Found a two-case suite that detects all six reachable grader mutations. The isolated boundary generator used three cases.

Read null witnesses together with the search bound. If a sequence reaches multiple failures at once, its verdict can mask a missing rule. The mutation study considers the complete set of violated resources. A grader returning only its first error exposes less information.

## [Probability of the first budget violation](docs/advanced-engine.md)

The [Go engine](engines/main.go) propagates a distribution over reachable states for a finite sequence of independent actions. It measures how often the grader rejects a run, which action triggers rejection and which budgets fail together.

```sh
go run ./engines < examples/input.json
```

[Go implementation](engines/main.go) · [Test cases](engines/main_test.go) · [Example result](engines/result.json)

## Read the implementation

| Question | Start here |
| --- | --- |
| Which assumptions drive the result? | [Derivation, worked example and failure modes](docs/methods.md) |
| What does the estimator actually compute? | [Core implementation](verifierbounds/model.py) and [audit](verifierbounds/audit.py) |
| Which checks are independent? | [Verification protocol](docs/verification.md) and [Rust computation](native/check.rs) |
| How are runs stored and compared? | [Architecture and transaction model](docs/architecture.md) |
| How do I replay a batch? | [Operator guide](docs/operations.md) |
| How do I challenge the assumptions? | [Tests](tests) and [experiment design](docs/experiment.md) |

## Scope and provenance

Costs cannot decrease. This lets the search prune any violating prefix. The model excludes refunds, timeouts and tools whose costs depend on previous calls. A hard state budget prevents unbounded memory use. The example uses synthetic data. Its results are a check on the implementation and carry no empirical performance claim.

This research prototype includes AI-assisted code and documentation. The model, audit, experiment and Rust calculation are specific to this project. The local run service, Go client and Java comparison utility follow a shared implementation across the portfolio so each repository can run independently.
