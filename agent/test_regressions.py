"""Contract tests use controlled planner decisions. See live_checks.py for actual inference."""

import json
import pytest
from agent import engine
from agent.engine import Turn, run

OPTIONS = "I have eggs, chicken and Greek yogurt. Can I increase protein without adding many calories?"


def direct(*args):
    return "answer", []


@pytest.mark.parametrize(
    "diet,leader", [("vegetarian", "greek yogurt"), ("unrestricted", "chicken")]
)
def test_protein_ranking_is_scoped_and_data_driven(monkeypatch, diet, leader):
    monkeypatch.setattr(engine, "decide", direct)
    result = run(Turn(question=OPTIONS, diet=diet, items=[{"name": "shrimp"}]))
    evidence = result["evidence"]["compare_foods"]
    assert leader in result["answer"]
    assert evidence["protein_density_leader"] == leader
    assert "shrimp" not in evidence["ranked"]
    assert "Evidence required: compare_foods" in result["events"]


@pytest.mark.parametrize(
    "diet,count", [("vegan", 0), ("vegetarian", 2), ("unrestricted", 3)]
)
def test_referenced_group_after_preference_change(monkeypatch, diet, count):
    monkeypatch.setattr(engine, "decide", direct)
    result = run(
        Turn(
            question="Which of those three would work now?",
            history=[
                {
                    "question": "I'm vegetarian. " + OPTIONS,
                    "answer": "Check the comparison.",
                }
            ],
            diet=diet,
            items=[{"name": "rice"}],
        )
    )
    evidence = result["evidence"]["compare_foods"]
    assert len(evidence["per_100g"]) == count
    assert len(evidence["excluded"]) == 3 - count
    assert "rice" not in result["answer"]
    assert ("None" in result["answer"]) == (count == 0)


def test_planner_sees_history(monkeypatch):
    def infer(system, prompt, schema, limit):
        data = json.loads(prompt)
        assert data["previous"][0]["user"] == "Can I use tofu?"
        assert data["foods"] == ["beans"]
        return {"action": "check_diet", "foods": []}

    monkeypatch.setattr(engine, "infer", infer)
    engine.decide(
        Turn(
            question="What about it?",
            items=[{"name": "beans"}],
            history=[{"question": "Can I use tofu?", "answer": "Yes"}],
        ),
        {},
    )


def test_abstention_stops_before_extraction(monkeypatch):
    calls = []

    def infer(*args):
        calls.append(args[-1])
        return {"category": "other", "description": "object"}

    monkeypatch.setattr(engine, "infer", infer)
    result = engine.see((b"preview", b"full"))
    assert not result["food_detected"] and calls == [b"preview"]
    assert "reference" not in result


def test_calculator_without_serving(monkeypatch):
    monkeypatch.setattr(engine, "decide", direct)
    result = run(
        Turn(question="How many calories?", items=[{"name": "rice", "id": 168878}])
    )
    assert result["evidence"]["measure_plate"] == {"missing": ["rice"]}
    assert "grams" in result["answer"]
