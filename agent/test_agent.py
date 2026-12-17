import pytest

from agent.nutrition import CATALOG, lookup, totals


def test_fdc():
    assert lookup("white rice")[0]["id"] == 168878
    assert lookup("macaroni")[0]["id"] == 169737
    assert lookup("chickpeas")[0]["id"] == 173757
    assert lookup("zzzzz unknown stuff") == []
    assert len(CATALOG) > 7000
    meal = totals([{"id": 168878, "grams": 100}, {"id": 172421, "grams": 100}])
    assert meal["kcal"] == 246 and meal["protein"] == 11.7
    with pytest.raises(ValueError):
        totals([{"id": 168878, "grams": -10}])
    with pytest.raises(ValueError):
        totals([{"id": 123, "grams": 50}])


from agent.engine import Plate, Turn, invoke, normalize_result, policy


def test_missing_is_not_zero():
    turn = Turn(items=[{"name": "beans"}], question="How many calories?")
    assert invoke("measure_plate", turn, [])["missing"] == ["beans"]
    assert "totals" not in invoke("measure_plate", turn, [])
    with pytest.raises(ValueError):
        Turn(question="test", items=[{"name": "onions", "id": 168878, "grams": 123}])
    assert (
        invoke(
            "measure_plate",
            Turn(
                items=[{"name": "rice", "id": 168878, "grams": 100}], question="energy?"
            ),
            [],
        )["totals"]["kcal"]
        == 130
    )


def test_policies():
    prefs = policy(
        Turn(
            question="I have chicken, egg, and yogurt.",
            history=[{"question": "I am vegetarian", "answer": "ok"}],
        )
    )
    assert prefs == "vegetarian"
    turn = Turn(question="Compare them", diet="vegetarian")
    result = invoke(
        "compare_foods", turn, ["chicken", "eggs", "greek yogurt", "unknown food"]
    )
    assert result["excluded"] == ["chicken"] and result["unmatched"] == ["unknown food"]
    assert len(result["per_100g"]) == 2
    assert invoke(
        "compare_foods",
        Turn(question="swap?", diet="vegan"),
        ["chicken", "eggs", "tofu"],
    )["excluded"] == ["chicken", "eggs"]
    with pytest.raises(ValueError):
        invoke("unknown", turn, [])


def test_cleaning_and_limit():
    assert normalize_result(
        {
            "dish": "rice",
            "ingredients": ["rice", "Rice", " rice ", "onion"],
            "question": "What sauce?",
        }
    )["ingredients"] == ["rice", "onion"]
    with pytest.raises(ValueError):
        Plate(dish="x", ingredients=["rice"] * 11, question="?")
    with pytest.raises(ValueError):
        Turn(question="x" * 900)


from agent.engine import check_response, requirements


def test_tool_requirements():
    t = Turn(
        question="I have eggs, chicken and Greek yogurt. Can I increase protein without adding many calories?",
        diet="vegetarian",
    )
    assert requirements(t) == ["compare_foods"]
    assert requirements(Turn(question="How much protein is in the whole meal?")) == [
        "measure_plate"
    ]
    assert requirements(Turn(question="How do I cook this?")) == []
    assert not check_response("Add chicken on top.", "vegetarian")
    assert not check_response("I measured 500 kcal.", "none")
    assert check_response("Swap some rice for lentils.", "vegan")


from agent.engine import writing_input


def test_writer_receives_only_eligible_swap_options():
    t = Turn(diet="vegetarian", question="Can I add chicken, eggs or plain yogurt?")
    result = invoke("compare_foods", t, ["chicken", "eggs", "plain yogurt"])
    payload = writing_input(t, {"compare_foods": result})
    assert "chicken" not in str(payload).lower()
    assert result["excluded"] == ["chicken"]


from fastapi.testclient import TestClient

from agent.api import app

client = TestClient(app, base_url="http://127.0.0.1:18779")


def test_input_handling():
    assert (
        client.post(
            "/scan", content=b"no", headers={"content-type": "image/jpeg"}
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/scan", content=b"no", headers={"content-type": "text/plain"}
        ).status_code
        == 415
    )
    assert client.post("/ask", json={"question": ""}).status_code == 422
    assert (
        client.post(
            "/ask", json={"question": "a"}, headers={"origin": "https://example.com"}
        ).status_code
        == 403
    )
    assert client.post("/lookup", json={"name": "lentils"}).json()[0]["id"] == 172421
    assert (
        client.post("/ask", json={"question": "Is my food safe for an allergy?"})
        .json()["events"][0]
        .startswith("Safety")
    )
    assert client.get("/agent/foods.json").status_code == 404


from agent.reference import identify


def test_index_uses_actual_overlap(monkeypatch):
    # The development recipe cache is optional and is never shipped.
    from agent import reference

    monkeypatch.setattr(
        reference,
        "INDEX",
        {
            "1": {
                "name": "Koshari",
                "staples": {"rice", "brown lentils", "chickpeas", "onion", "macaroni"},
            },
            "2": {"name": "Rice bowl", "staples": {"rice", "onion", "tomatoes"}},
        },
    )
    assert identify(["rice", "rice", "rice"]) is None
    assert identify(["salmon", "avocado"]) is None
    assert identify(["xyz"]) is None
    assert (
        identify(["macaroni", "chickpeas", "rice", "lentils", "onions"])["name"]
        == "Koshari"
    )


def test_amount_receipt():
    t = Turn.model_validate(
        {
            "items": [{"name": "rice", "id": 168878, "grams": 200}],
            "question": "How many calories?",
        }
    )
    r = invoke("measure_plate", t, [])
    assert r["sources"][0]["grams"] == 200 and r["sources"][0]["id"] == 168878
    assert r["totals"]["kcal"] == 260


def test_sample_gallery_only_serves_six_distinct_photos():
    import hashlib
    from io import BytesIO

    from PIL import Image

    photos = set()
    for i in range(1, 7):
        r = client.get(f"/samples/{i}.jpg")
        assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
        with Image.open(BytesIO(r.content)) as image:
            assert image.width >= 320 and not image.getexif()
            image.verify()
        photos.add(hashlib.sha256(r.content).digest())
    assert len(photos) == 6
    for name in ["0.jpg", "7.jpg", "plate.jpg", "foods.json"]:
        assert client.get("/samples/" + name).status_code == 404
