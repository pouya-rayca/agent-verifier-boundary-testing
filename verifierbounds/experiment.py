"""Find the smallest suite that detects all reachable mutations."""

import json
from itertools import product

from .audit import audit, verdict
from .model import analyze


def cover(data):
    mutations = list(product(sorted(data["caps"]), ["delete", "strict", "loose"]))
    if (
        len(mutations) > 15
        or sum(len(data["actions"]) ** n for n in range(data["max_depth"] + 1)) > 50000
    ):
        raise ValueError("oracle budget exceeded")
    masks = {}
    full = 0
    for n in range(data["max_depth"] + 1):
        for seq in product(sorted(data["actions"]), repeat=n):
            if seq and verdict(data, seq[:-1]):
                continue
            expected = verdict(data, seq)
            mask = sum(
                1 << j
                for j, (k, m) in enumerate(mutations)
                if verdict(data, seq, k, m) != expected
            )
            if mask:
                masks.setdefault(mask, seq)
            full |= mask
    solutions = {0: []}
    for mask, seq in masks.items():
        for prev, suite in list(solutions.items()):
            nxt = prev | mask
            if nxt not in solutions or len(suite) + 1 < len(solutions[nxt]):
                solutions[nxt] = suite + [list(seq)]
    return {
        "minimum_suite": solutions[full],
        "detectable": full.bit_count(),
        "unreachable": [m for i, m in enumerate(mutations) if not full & (1 << i)],
    }


def experiment():
    data = {
        "caps": {"actions": 3, "cost": 6},
        "actions": {
            "read": {"actions": 1, "cost": 2},
            "write": {"actions": 1, "cost": 5},
            "wait": {"actions": 1, "cost": 0},
        },
        "max_depth": 4,
    }
    isolated = audit(data, analyze(data))
    return {
        "oracle": cover(data),
        "isolated_cases": isolated["cases"],
        "isolated_detected": sum(
            r["detected_by"] is not None for r in isolated["mutants"]
        ),
    }


if __name__ == "__main__":
    print(json.dumps(experiment(), sort_keys=True, allow_nan=False, indent=2))
