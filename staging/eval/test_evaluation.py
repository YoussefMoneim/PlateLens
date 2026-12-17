import unittest, json
from score import here,correct,load
from compare import BASE,SYSTEM,PROMPTS
import hashlib

class TestEvaluation(unittest.TestCase):
    def test_staging_prompt(self):
        worker=(here.parent/"worker.mjs").read_text()
        self.assertIn("uncertain",worker)  # Live prompt now collects uncertainty. Historical hashes below stay frozen.
        self.assertIn(SYSTEM,worker)

    def test_disjoint_samples(self):
        rows=json.loads((here/"manifest.json").read_text())
        hashes=json.loads((here/"pixels.json").read_text())
        for group in [rows,hashes]:
            self.assertEqual([r["id"] for r in group],list(range(12)))
            self.assertEqual(len({r["sha256"] for r in group}),12)
        self.assertEqual(len({r["reference"] for r in rows}),12)
        for r in rows:
            self.assertEqual(r['split'],'dev' if r['id']<6 else 'holdout')
            self.assertTrue(all(not correct(p,r['accepted']) for p in PROMPTS.values()))

    def test_scores(self):
        self.assertTrue(correct("Lebanese Fattoush Salad",["fattoush"]))
        self.assertFalse(correct("Salad",["fattoush"]))
        self.assertFalse(correct("Wonderful",["ful"]))
        self.assertTrue(correct("Künefe",["kunefe"]))

    def test_complete_saved_run(self):
        rows = load()
        expected = {"staging": ["baseline"], "dev": list(PROMPTS),
                    "holdout": ["baseline", "regional"]}
        for split, variants in expected.items():
            ids = range(6, 12) if split == "holdout" else range(6)
            self.assertCountEqual(
                [(r["id"], r["variant"]) for r in rows if r["split"] == split],
                [(i, v) for i in ids for v in variants])
        failures = [r for r in rows if not r["prediction"]]
        self.assertEqual(len(failures), 1)
        self.assertEqual(failures[0]["match"], 0)
        refs = json.loads((here/"manifest.json").read_text())
        local = list(map(json.loads, (here/"local.jsonl").read_text().splitlines()))
        self.assertCountEqual([r["id"] for r in local], range(12))
        self.assertEqual(sum(correct(r.get("dish", ""), refs[r["id"]]["accepted"])
                             for r in local), 1)

    def test_integrity(self):
        for r in load():
            self.assertEqual(r['status'],200)
        for split in ['dev','holdout']:
            path=here/(split+'.jsonl')
            if not path.exists():continue
            for row in map(json.loads,path.read_text().splitlines()):
                expected=hashlib.sha256((SYSTEM+PROMPTS[row["variant"]]).encode()).hexdigest()
                self.assertEqual(row["prompt_hash"],expected)

if __name__=='__main__':unittest.main()
