"""Bounded model checking for additive tool budgets."""

from collections import deque


def validate(data):
    caps = data["caps"]
    actions = data["actions"]
    depth = data["max_depth"]
    if not caps or not actions or type(depth) != int or not 0 <= depth <= 1000:
        raise ValueError("invalid search parameters")
    for row in [caps, *actions.values()]:
        if row.keys() != caps.keys() or any(
            type(v) != int or v < 0 for v in row.values()
        ):
            raise ValueError("need complete nonnegative integer vectors")
    return tuple(sorted(caps))


def path(parent, state):
    result = []
    while parent[state] is not None:
        state, action = parent[state]
        result.append(action)
    return result[::-1]


def analyze(data):
    keys = validate(data)
    cap = tuple(data["caps"][k] for k in keys)
    choices = [
        (name, tuple(row[k] for k in keys))
        for name, row in sorted(data["actions"].items())
    ]
    above = dict.fromkeys(keys)
    equal = dict.fromkeys(keys)
    start = (0,) * len(keys)
    queue = deque([(start, 0)])
    parent = {start: None}
    while queue:
        state, depth = queue.popleft()
        for k, v, c in zip(keys, state, cap):
            if v == c and equal[k] is None:
                equal[k] = path(parent, state)
        if depth == data["max_depth"]:
            continue
        for action, vector in choices:
            nxt = tuple(a + b for a, b in zip(state, vector))
            bad = [k for k, v, c in zip(keys, nxt, cap) if v > c]
            if len(bad) == 1 and above[bad[0]] is None:
                above[bad[0]] = path(parent, state) + [action]
            if bad or nxt in parent:
                continue
            if len(parent) >= 150000:
                raise ValueError("state budget exceeded")
            parent[nxt] = state, action
            queue.append((nxt, depth + 1))
    return {
        "reachable_valid_states": len(parent),
        "isolated_failures": above,
        "at_limit": equal,
    }
