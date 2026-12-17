"""Synthetic, deterministic integration checks. Never upload photos or call the planner."""
import httpx

origin = "https://platelens-staging.platelens-dist.workers.dev"
with httpx.Client(base_url=origin, trust_env=False, headers={"Origin": origin, "X-PlateLens-Consent":"synthetic-v1"},timeout=30) as client:
    assert "What main ingredient, if any, is missing?" in client.get("/").raise_for_status().text
    assert "Confirmed · check preparation" in client.get("/app.js").text
    first = dict(name="rice",id=168878,grams=100)
    second = dict(name="lentils",id=172421,grams=100,review="confirmed")
    body=dict(complete=True,diet="none",dish="",question="How many calories?",history=[],items=[first,second])

    def check(path="/estimate"):
        data=client.post(path,json=body).raise_for_status().json()
        assert not any("Model selected" in e for e in data["events"])
        return data["evidence"]["measure_plate"]

    assert check()==check("/ask")=={"pending":["rice"]}
    first["review"]="unsure"
    partial=check()
    assert partial["totals"]["kcal"]==116 and partial["excluded"]==["rice"]
    first["review"]="confirmed"
    assert check()["totals"]["kcal"]==246
    body["complete"]=False
    assert check()["excluded"]==["possible missing ingredients"]
    body["complete"]=True
    first["grams"]=200
    assert check()["totals"]["kcal"]==376
    first["grams"]=None
    assert check()=={"missing":["rice"]}
    print("PASS · staging UI, both gates, excluded, confirmed, edited and missing portions")
