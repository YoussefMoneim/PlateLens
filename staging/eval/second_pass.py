"""Exploratory offline re-identification. No source labels or photographs in the prompt."""
from pathlib import Path
import json,time,hashlib
import httpx
here=Path(__file__).resolve().parent
system="""You are a culinary historian. Infer one likely traditional dish name from a noisy food detector's list. The likely region is the Middle East and neighboring cuisines. The detector can miss core ingredients, mistake garnishes for mains and misidentify meats. Prefer a specific traditional name in Latin letters if supported by the combination. If many dishes fit, say Unknown. Give a short question to resolve the ambiguity. No list of alternatives."""
schema={"type":"object","properties":{"dish":{"type":"string","maxLength":60},"question":{"type":"string","maxLength":140}},"additionalProperties":False,"required":["dish","question"]}
with httpx.Client(base_url="http://127.0.0.1:18778",trust_env=False,timeout=60) as c:
    for _ in range(45):
        try:
            if c.get('/health').json().get('status')=='ok':break
        except httpx.HTTPError:pass
        time.sleep(1)
    else:raise RuntimeError("Local server unavailable")
    with (here/"local.jsonl").open('x') as f:
        for split in ["dev","holdout"]:
            for row in map(json.loads,(here/(split+".jsonl")).read_text().splitlines()):
                if row['variant']!='baseline':continue
                req={"model":"local","messages":[{"role":"system","content":system},{"role":"user","content":json.dumps(row['ingredients'])}],"seed":123,"temperature":0.1,"max_tokens":130,"response_format":{"type":"json_schema","json_schema":{"name":"result","schema":schema}}}
                res=c.post("/v1/chat/completions",json=req).raise_for_status()
                try: result=json.loads(res.json()['choices'][0]['message']['content'])
                except ValueError:result={"error":"schema"}
                record=dict(id=row['id'],split=split,seconds=round(res.elapsed.total_seconds(),2),**result)
                print(record)
                print(json.dumps(record,ensure_ascii=False),file=f,flush=True)
