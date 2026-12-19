import pytest

from verifierbounds.audit import audit
from verifierbounds.model import analyze


@pytest.mark.parametrize("step,expected", [(1, 1), (2, 2 / 3), (4, 1 / 3)])
def test_mutations(step, expected):
    d = {"caps": {"a": 2}, "actions": {"read": {"a": step}}, "max_depth": 4}
    assert audit(d, analyze(d))["mutation_score"] == pytest.approx(expected)


def test_empty_witness():
    d = {"caps": {"a": 0}, "actions": {"read": {"a": 1}}, "max_depth": 1}
    assert audit(d, analyze(d))["mutation_score"] == 1
