"""Check the optional local recipe index after the blind comparisons."""
import json,sys
from score import correct,here
sys.path.insert(0,str(here.parents[1]))
from agent.reference import INDEX,identify
if not INDEX: raise SystemExit('No development recipe cache')
refs=json.loads((here/'manifest.json').read_text())
print(len(INDEX),'recipes')
print('Name coverage:',[r['reference'] for r in refs if any(correct(food['name'],r['accepted']) for food in INDEX.values())])
for s in ['dev','holdout']:
    for r in map(json.loads,(here/(s+'.jsonl')).read_text().splitlines()):
        if r['variant']!='baseline':continue
        match=identify(r['ingredients'])
        if match:print(refs[r['id']]['reference'],match)
