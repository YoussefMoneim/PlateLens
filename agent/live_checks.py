"""Run against the local preview. No download, external endpoint or private photo required."""

import hashlib
from pathlib import Path

import httpx

FIXTURES = {
    "unseen.jpg": "9c031d80a1c52da5eca790db896baffec6a7e52bf786cdb7bbfca5c7f880e6a1",
    "control.png": "3cd9ab173f7178c0a16bba9f867062b58b5d60918d5aeb8ced85cba0b24c353a",
}


def check(client):
    for file, digest in FIXTURES.items():
        data = (Path(".cache/recovery") / file).read_bytes()
        assert hashlib.sha256(data).hexdigest() == digest
        mime = "image/jpeg" if file.endswith(".jpg") else "image/png"
        result = (
            client.post("/scan", content=data, headers={"Content-Type": mime})
            .raise_for_status()
            .json()
        )
        print(file, result.get("ingredients"), result["events"], result["elapsed"])
        if file == "control.png":
            assert result["food_detected"] is False
        else:
            assert (
                len({"orange", "lime", "lemon", "kiwi"} & set(result["ingredients"]))
                >= 2
            )

    history = []
    items = [{"name": "rice"}, {"name": "lentils"}]

    def ask(question, diet):
        response = client.post(
            "/ask",
            json=dict(question=question, diet=diet, items=items, history=history[-4:]),
        )
        turn = response.raise_for_status().json()
        print(question, turn["answer"], turn["events"], turn["elapsed"])
        history.append(dict(question=question, answer=turn["answer"]))
        return turn["evidence"]

    assert "missing" in ask("How many calories?", "vegetarian")["measure_plate"]
    comparison = ask(
        "I have eggs, chicken and Greek yogurt. Can I increase protein without adding many calories?",
        "vegetarian",
    )["compare_foods"]
    assert (
        "chicken" in comparison["excluded"]
        and comparison["protein_density_leader"] == "greek yogurt"
    )
    vegan = ask("Which of those three would work now?", "vegan")["compare_foods"]
    assert not vegan["per_100g"] and len(vegan["excluded"]) == 3
    items[0].update(id=168878, grams=100)
    items[1].update(id=172421, grams=100)
    assert (
        ask("How many calories now?", "unrestricted")["measure_plate"]["totals"]["kcal"]
        == 246
    )
    items[0]["grams"] = 200
    assert (
        ask("How many calories now?", "unrestricted")["measure_plate"]["totals"]["kcal"]
        == 376
    )
    # Human evaluation required for the free-form response.
    ask("How can I crisp the rice without an oven?", "unrestricted")


if __name__ == "__main__":
    with httpx.Client(
        base_url="http://127.0.0.1:18780", timeout=115, trust_env=False
    ) as client:
        check(client)
