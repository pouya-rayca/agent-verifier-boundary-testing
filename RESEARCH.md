# Why does a one-unit change make a cost check easier to test?

[Project overview](README.md) · [Baseline report](examples/report.json) · [Method notes](docs/methods.md) · [Model tests](tests/test_model.py)

## Enumerate reachable boundaries

The [grader fixture](examples/input.json) permits four actions and six units of storage. Each query costs two, each export costs seven, and a save costs one. An inspect action consumes a turn at zero cost. Vary only the cost cap.

| Cap | Valid equality witness | Isolated cost violation | Detected mutations across all resources |
|---:|---|---|---:|
| 11 | export, query, query | export, export | 8/9 |
| 12 | None | export, export | 7/9 |
| 13 | export, query, query, query | export, export | 9/9 |
| 14 | export, export | export, export, query | 8/9 |

Without an export the maximum feasible cost is eight. With one export, a save would exceed storage. The remaining three actions can only add zero, two, four or six cost units. Two exports already cost fourteen. A valid trace costing exactly twelve is therefore impossible under these constraints.

## Reproduce the comparison

After [installing the project](README.md#run-the-study), run this block from the repository root. It works on copies of the synthetic fixture and leaves the original files unchanged.

```sh
python - <<'PYTHON'
import json
from copy import deepcopy
from pathlib import Path
from verifierbounds.model import analyze
from verifierbounds.audit import audit

data = json.loads(Path("examples/input.json").read_text())
for cost in (11, 12, 13, 14):
    d = deepcopy(data)
    d["caps"]["cost"] = cost
    result = analyze(d)
    checks = audit(d, result)
    print(cost, result["at_limit"]["cost"], result["isolated_failures"]["cost"],
          checks["mutation_score"])
PYTHON
```

## Read a surviving mutation carefully

At cap 12, accepting equality and rejecting equality agree on all traces whose other resources remain valid. The loose mutation is different. A trace costing 13 exists, but the shortest isolated violation in the generated suite costs 14. Both the original and the one-unit-looser cost rule reject it.

Use the [audit](examples/report.json) to distinguish a missing witness in the suite from an unreachable state. Inspect the full list of failing resources when evaluating a mutation. A Boolean verdict can hide a change to one failed rule when another still rejects the trace.

The [first-violation study](docs/advanced-engine.md) assigns probabilities to actions. It asks how often a boundary is crossed under a policy. Reachability alone assigns no frequency to a witness.

## Trace the calculation

[Model](verifierbounds/model.py) · [Audit](verifierbounds/audit.py) · [Audit tests](tests/test_audit.py) · [Controlled experiment](verifierbounds/experiment.py)

## Related experiment

[Sequential monitoring and optional stopping](monitoring/README.md)

With a constant 5% failure probability, testing after every episode gave a 25.28% chance of at least one false alarm within 400 runs. A sequential mixture test gave 2.44%. The [exact calculation](monitoring/results.json) also measures the cost in detection power.
