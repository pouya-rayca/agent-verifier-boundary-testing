import pytest

from verifierbounds.model import analyze


def test_masked():
    d = {
        "caps": {"a": 1, "b": 1},
        "actions": {"both": {"a": 2, "b": 2}},
        "max_depth": 3,
    }
    assert analyze(d)["isolated_failures"] == {"a": None, "b": None}


@pytest.mark.parametrize("cap", [0, 1, 2, 7])
def test_minimal(cap):
    d = {
        "caps": {"a": cap},
        "actions": {"idle": {"a": 0}, "one": {"a": 1}},
        "max_depth": 9,
    }
    r = analyze(d)
    assert r["isolated_failures"]["a"] == ["one"] * (cap + 1)
    assert r["at_limit"]["a"] == ["one"] * cap
    assert r["reachable_valid_states"] == cap + 1


def test_negative():
    with pytest.raises(ValueError):
        analyze({"caps": {"a": 2}, "actions": {"refund": {"a": -1}}, "max_depth": 2})
