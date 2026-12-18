# Experimental protocol

**Find the smallest suite that detects all reachable mutations**

Enumerate every action sequence up to a finite depth, discarding those with invalid proper prefixes. Represent mutation detections as bit masks and solve an exact set cover by dynamic programming. This comparison separates faults missed by shortest isolated witnesses from faults unreachable in the bounded experiment. Other inputs can make set cover prohibitively expensive.

## Reproduction

```sh
python -m verifierbounds.experiment > reproduced.json
python -m pytest -q tests/test_experiment.py tests/test_audit.py
```

Run these commands from the repository root. The study constructs its own cases in [experiment.py](../verifierbounds/experiment.py). Editing the CLI example changes a separate run. Keep both inputs when reporting a discrepancy.

## Recorded observation

Found a two-case suite that detects all six reachable grader mutations. The isolated boundary generator used three cases.

[Inspect the recorded values](../examples/experiment.json). The numbers describe one scripted experiment. Signal strength, sampling scheme and input distribution constrain any extrapolation.

## A falsification exercise

Add a zero-cost action that leaves every counter unchanged. The reachable state count and shortest witness lengths should remain unchanged. A change indicates that state deduplication is broken.

Keep the original file unchanged and write the altered data to `alternative.json`. Run the following comparison before inspecting any aggregate metric.

```sh
verifier-boundaries examples/input.json > baseline.json
verifier-boundaries alternative.json > alternative-report.json
diff -u baseline.json alternative-report.json
```

A nonzero diff exit status is expected when the output changes. Check which fields moved, whether the change propagated to the audit and whether it is consistent with the mechanism above.

## What to record in a replication

Include the exact Git revision, input, Python version, dependencies, random seed where applicable and both reports. Describe any excluded cases, changed denominators or unavailable metrics. Record a null result as carefully as a positive one.

Read null witnesses together with the search bound. If a sequence reaches multiple failures at once, its verdict can mask a missing rule. The mutation study considers the complete set of violated resources. A grader returning only its first error exposes less information.
