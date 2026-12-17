"""Download the public fixtures by immutable expected hash. Never access personal libraries."""
from pathlib import Path
import json,hashlib,time
from urllib.parse import urlsplit
import httpx
here=Path(__file__).resolve().parent
folder=Path(".cache/region")
folder.mkdir(parents=True,exist_ok=True)
with httpx.Client(headers={"User-Agent":"PlateLens educational evaluation (https://github.com/YoussefMoneim/PlateLens)"},timeout=40,trust_env=False) as c:
    for row in json.loads((here/'manifest.json').read_text()):
        url=urlsplit(row['source'])
        if url.scheme!='https' or url.netloc!='upload.wikimedia.org' or not url.path.startswith('/wikipedia/commons/'):
            raise ValueError("Expected a public Commons image")
        path=folder/f"{int(row['id'])}.jpg"
        if path.is_file():data=path.read_bytes()
        else:
            data=c.get(row['source']).raise_for_status().content
            time.sleep(1)
        if hashlib.sha256(data).hexdigest()!=row['sha256']:raise ValueError(f"{path} changed, review source before proceeding")
        if not path.exists():
            with path.open('xb') as f:f.write(data)
        print(path,'OK')
