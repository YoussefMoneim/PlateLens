"""Run only the development split against the deployed staging application."""
import hashlib,json,time
from pathlib import Path
import httpx

here=Path(__file__).resolve().parent
def inputs():
    for row in json.loads((here/'pixels.json').read_text()):
        b=Path(f".cache/region/{row['id']}.bin").read_bytes()
        if hashlib.sha256(b).hexdigest()!=row['sha256']:
            raise ValueError("Unexpected input hash")
        yield row['id'],b

if __name__=='__main__':
    base="https://platelens-staging.platelens-dist.workers.dev"
    with httpx.Client(base_url=base,trust_env=False,timeout=60) as c, (here/'staging.jsonl').open("x") as f:
        for i,b in inputs():
            if i>=6:break
            r=c.post('/scan',content=b,headers={'Origin':base,'Content-Type':'image/jpeg','X-PlateLens-Consent':'custom-photo-v1'})
            d=r.json()
            d.pop('matches',None)
            row=dict(id=i,status=r.status_code,**d)
            print(row)
            print(json.dumps(row),file=f,flush=True)
            if r.status_code==429:break
            time.sleep(1)
