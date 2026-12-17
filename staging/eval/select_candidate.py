"""Choose the variant using development labels only. Prefer no extra context on ties."""
import json
from score import here,load
rows=[r for r in load() if r['split']=='dev']
by_name={}
for name in ('visual','regional','baseline'):
    group=[r for r in rows if r['variant']==name]
    if {r['id'] for r in group}!=set(range(6)):raise ValueError("Incomplete development split")
    by_name[name]=sum(r['match'] for r in group)
choice='regional' if by_name['regional']>by_name['visual'] else 'visual'
with (here/'selection.json').open('x') as f:
    json.dump(dict(candidate=choice,correct_out_of_six=by_name),f,indent=2)
    f.write('\n')
print(choice,by_name)
