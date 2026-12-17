"""Live public staging checks. Sends numeric gallery IDs and synthetic text only."""

from pathlib import Path
import hashlib
import httpx

BASE = "https://platelens-staging.platelens-dist.workers.dev"
c = httpx.Client(base_url=BASE, trust_env=False, timeout=60)
consent = {"Origin": BASE, "X-PlateLens-Consent": "synthetic-v1"}


def post(path, body):
    r = c.post(path, json=body, headers=consent)
    print(path, r.status_code, round(r.elapsed.total_seconds(), 2))
    if not r.is_success:
        print(r.text[:250])
    data = r.raise_for_status().json()
    print({k: v for k, v in data.items() if k not in ("matches", "evidence")})
    return data


def check():
    assert c.get("/health").raise_for_status().json()["ready"]
    home = c.get("/").raise_for_status().text
    assert 'id="consent"' in home and 'type="file"' in home
    assert c.post("/scan", json={"sample": 1}).status_code == 403
    assert c.post("/scan", headers=consent, json={"sample": 7}).status_code == 422
    for i in range(1, 7):
        p = (
            Path("agent/samples") / f"{i}.jpg"
            if i <= 4
            else Path("demo/assets") / ("sushi.jpg" if i == 5 else "pizza.jpg")
        )
        assert (
            hashlib.sha256(
                c.get(f"/samples/{i}.jpg").raise_for_status().content
            ).digest()
            == hashlib.sha256(p.read_bytes()).digest()
        )
    print("Six public sample hashes, consent and allowlist verified")
    scan = post("/scan", {"sample": 1})
    assert scan["food_detected"] and scan["ingredients"]
    items = [
        dict(review="confirmed",name="rice", id=168878, grams=None),
        dict(review="confirmed",name="lentils", id=172421, grams=100),
    ]
    history = []

    def ask(question, diet="none"):
        data = post(
            "/ask",
            dict(
                question=question,
                history=history[-4:],
                items=items,
                dish="Test bowl",
                diet=diet,
            ),
        )
        history.append(dict(question=question, answer=data["answer"]))
        return data["evidence"]

    assert ask("How many calories?")["measure_plate"]["missing"] == ["rice"]
    for weight, total in [(100, 246), (200, 376)]:
        items[0]["grams"] = weight
        assert ask("How many calories now?")["measure_plate"]["totals"]["kcal"] == total
    comparison = ask(
        "I have eggs, chicken and Greek yogurt. Can I increase protein without adding many calories?",
        "vegetarian",
    )["compare_foods"]
    assert (
        comparison["protein_density_leader"] == "greek yogurt"
        and "chicken" in comparison["excluded"]
    )
    assert (
        len(
            ask("Which of those three would work now?", "vegan")["compare_foods"][
                "excluded"
            ]
        )
        == 3
    )
    ask("How could I crisp the cooked rice without an oven?")
    print("PASS. Inspect free-form quality separately.")


if __name__ == "__main__":
    check()
