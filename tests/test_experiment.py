import pytest

from verifierbounds.experiment import cover


@pytest.mark.parametrize("cap", [0, 1, 2])
def test_cover_bound(cap):
    r = cover(
        {"caps": {"calls": cap}, "actions": {"step": {"calls": 1}}, "max_depth": 3}
    )
    assert r["detectable"] == 3
    assert len(r["minimum_suite"]) == 2


def test_unreachable():
    r = cover(
        {"caps": {"calls": 10}, "actions": {"step": {"calls": 1}}, "max_depth": 1}
    )
    assert r["detectable"] == 0
    assert len(r["unreachable"]) == 3
