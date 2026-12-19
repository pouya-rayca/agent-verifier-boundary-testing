# Verifier Boundaries

Find minimal, isolated counterexamples for resource-constrained agent graders.

## Research question

Does each grader limit have a test that actually isolates it? Traverse reachable resource vectors breadth first. A failure witness must violate exactly one cap on its last action while every earlier prefix is valid. Equality witnesses catch graders that reject a value at the allowed limit.

## Run an experiment

Use Python 3.11 or 3.12. The example runs locally without API keys or a network connection after installation.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -e '.[test]'
verifier-boundaries examples/input.json
python -m pytest -q
```

[Input fixture](examples/input.json) · [Example output](examples/report.json) · [Implementation](verifierbounds/model.py)

## Data and interpretation

Supply inclusive integer caps and complete, nonnegative per-action resource vectors. The depth bound limits the number of actions in a witness. State merging is exact for additive, history-independent costs. Alphabetical action ordering breaks shortest-path ties. A null witness means none was found within the stated bound.

## Scope

Costs cannot decrease. This lets the search prune any violating prefix. The model excludes refunds, timeouts and tools whose costs depend on previous calls. A hard state budget prevents unbounded memory use. The example uses synthetic data. Its results are a check on the implementation and carry no empirical performance claim.

## Validation study

Measure the mutation coverage of a generated boundary suite. Replay generated cases through a separate evaluator. For each resource, simulate deleting the check, rejecting equality and increasing the cap by one. A mutation survives if no case changes the verdict. Survival may reflect an unreachable boundary.

See the [analysis](verifierbounds/audit.py) and [regression cases](tests/test_audit.py). The command includes these results under `audit`.
