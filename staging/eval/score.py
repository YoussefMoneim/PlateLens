"""Score saved predictions with frozen aliases. No reference labels enter inference."""
import csv, json, re, statistics, unicodedata
from pathlib import Path
from collections import defaultdict

here=Path(__file__).resolve().parent

def normalize(text):
    plain=unicodedata.normalize("NFKD",text.casefold()).encode("ascii","ignore").decode()
    return " ".join(re.findall("[a-z0-9]+",plain))

def correct(text,aliases):
    value=" "+normalize(text)+" "
    return any(" "+normalize(a)+" " in value for a in aliases)

def load():
    refs={r["id"]:r for r in json.loads((here/"manifest.json").read_text())}
    rows=[]
    for split in ("staging","dev","holdout"):
        p=here/(split+".jsonl")
        if not p.exists():continue
        for r in map(json.loads,p.read_text().splitlines()):
            ref=refs[r["id"]]
            assert split=="staging" or ref["split"]==split
            name=r.get("dish","")
            rows.append(dict(split=split,id=r["id"],reference=ref["reference"],variant=r.get("variant","baseline"),
              prediction=name,match=int(correct(name,ref["accepted"])),seconds=r.get("seconds",r.get("elapsed")),
              ingredient_count=len(r.get("ingredients",[])),status=r["status"]))
    assert len({(r["split"],r["id"],r["variant"]) for r in rows})==len(rows)
    return rows

def report(rows):
    groups=defaultdict(list)
    for r in rows:groups[(r["split"],r["variant"])].append(r)
    for key,rs in groups.items():
        print(*key, str(sum(r["match"] for r in rs))+"/"+str(len(rs)), "median", round(statistics.median(r["seconds"] for r in rs),2))
    with (here/"scores.csv").open("w",newline="") as f:
        w=csv.DictWriter(f,fieldnames=rows[0].keys(),lineterminator="\n")
        w.writeheader()
        w.writerows(rows)

if __name__=="__main__":report(load())
