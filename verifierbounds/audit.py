"""Replay generated cases through a separate evaluator. For each resource, simulate deleting the check, rejecting equality and increasing the cap by one. A mutation survives if no case changes the verdict. Survival may reflect an unreachable boundary."""


def verdict(data, sequence, key=None, mutation=None):
    totals = dict.fromkeys(data["caps"], 0)
    for action in sequence:
        for k, v in data["actions"][action].items():
            totals[k] += v
    failed = []
    for k, c in data["caps"].items():
        if k == key:
            if mutation == "delete":
                continue
            if mutation == "strict":
                c -= 1
            if mutation == "loose":
                c += 1
        if totals[k] > c:
            failed.append(k)
    return sorted(failed)


def audit(data, result):
    cases = {}
    for family in ("isolated_failures", "at_limit"):
        for key, seq in result[family].items():
            if seq is None:
                continue
            expected = [key] if family == "isolated_failures" else []
            if verdict(data, seq) != expected:
                raise ValueError("invalid witness")
            cases[tuple(seq)] = expected
    rows = []
    for key in sorted(data["caps"]):
        for mutation in ("delete", "strict", "loose"):
            witness = next(
                (
                    list(seq)
                    for seq, label in cases.items()
                    if verdict(data, seq, key, mutation) != label
                ),
                None,
            )
            rows.append({"resource": key, "mutation": mutation, "detected_by": witness})
    return {
        "cases": len(cases),
        "mutation_score": sum(r["detected_by"] is not None for r in rows) / len(rows),
        "mutants": rows,
    }
