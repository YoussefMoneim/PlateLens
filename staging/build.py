"""Assemble only public inputs. Run with the PlateLens native Python."""

import sys
import shutil
import json
from pathlib import Path

here = Path(__file__).resolve().parent
root = here.parent
sys.path.insert(0, str(root))
from agent.nutrition import ALIASES, CATALOG

out = Path(sys.argv[1]).resolve()
assert out.name == "platelens-dist" and not out.exists(), (
    "Use a fresh platelens-dist directory"
)
public = out / "public"
gallery = public / "samples"
gallery.mkdir(parents=True)
for file in ("wrangler.jsonc", "worker.mjs", "tools.mjs", "jpeg.mjs"):
    shutil.copyfile(here / file, out / file)
for i in range(1, 7):
    file = (
        root / "agent/samples" / f"{i}.jpg"
        if i < 5
        else root / "demo/assets" / {5: "sushi.jpg", 6: "pizza.jpg"}[i]
    )
    shutil.copyfile(file, gallery / f"{i}.jpg")
import re

index = {}
for key, food in CATALOG.items():
    for word in set(re.findall("[a-z0-9]+", food["description"].lower())):
        index.setdefault(
            word[:-1] if len(word) > 3 and word.endswith("s") else word, []
        ).append(key)
(out / "records.json").write_text(
    json.dumps(
        {"aliases": ALIASES, "foods": CATALOG, "index": index}, separators=(",", ":")
    )
)
ui = root / "agent/ui"
html = (ui / "index.html").read_text()


def swap(s, start, end, replacement):
    return s[: s.index(start)] + replacement + s[s.index(end, s.index(start)) :]


html = swap(html, "Checking local model", "</small>", "Staging · Workers AI")
html = swap(
    html,
    "Photo to conversation",
    '<div id="examples"',
    """Live meal analysis</small>
          <details class="guide"><summary>How it works &amp; where it fails</summary>
          <p>Both samples and uploads go through Llama 4 Scout. The model proposes ingredients. You confirm them, choose food records and supply weights. Code calculates nutrients from 7,793 USDA records.</p>
          <p>In a six-photo regional test, the original prompt named one dish correctly. On two later photos of menemen, Scout missed eggs both times. Similar-looking dishes remain difficult. Check the list before estimating.</p>
          <p>Try asking about total calories before adding weights. PlateLens will ask for missing information. Open Tool activity under a reply to see what ran.</p>
          <p>Built by Youssef Abdelmoneim · Cloudflare Workers AI · Limited free capacity</p></details>
          <h1>What’s on <em>your plate?</em></h1>
          <p>Upload a meal or choose a sample. Check what the model sees, then estimate nutrition using USDA records.</p>
          <div id="drop">
            <img id="image" hidden alt="Local preview of the resized photo">
            <div id="pick"><b>Choose a meal photo</b><p>JPEG, PNG or WebP · 6 MiB max · 16 MP max</p></div>
            <input id="file" type="file" autocomplete="off" aria-label="Choose or replace meal photo" accept="image/jpeg,image/png,image/webp">
          </div>
          <button id="removePhoto" type="button" hidden>Remove photo</button>
          <p class="dim">Your browser resizes the photo and removes original metadata before upload. Avoid faces, documents and sensitive details.</p>
          <label class="consent"><input id="consent" type="checkbox" autocomplete="off"> I agree to send <span id="scope">the selected public sample</span>, edits, optional preparation details and example questions to Cloudflare Workers AI for analysis.</label>
          <p class="dim">PlateLens does not save photos or chat. Limited daily capacity. <a href="https://developers.cloudflare.com/workers-ai/platform/data-usage/" target="_blank" rel="noreferrer">Cloudflare data use</a></p>
          <button type="button" id="scan" class="solid" disabled>Analyze my photo →</button>
          <h2>Or try a public example</h2>
          <p class="dim">After consent, select an example to run Llama 4 Scout. Remove a custom photo first to switch to examples.</p>
          """,
)
html = swap(
    html,
    '          <p class="dim">\n            Only the photo',
    "        </section>",
    '<p class="dim">Image results are tentative. Check the ingredients before relying on them.</p>\n',
)
html = swap(
    html,
    '<option value="none">',
    '<option value="vegetarian">',
    '<option value="none">No restrictions</option>\n',
)
html = (
    html.replace("Your question<textarea", "Ask about this meal · use fictional details<textarea")
    .replace(
        "Ask a question, describe what you have, or give a constraint…",
        "Example: Can I add tofu instead of eggs?",
    )
    .replace("Local Qwen3.5 2B", "Cloudflare Workers AI · Llama 4 Scout")
)
html = swap(html, "        · Recipe index:", "        <details>", "")
css = (
    (ui / "style.css").read_text()
    + """
.consent{display:block;padding:12px 16px;background:#f0ecdc;border-radius:10px;font-weight:500}
#consent{width:20px;height:20px;min-height:0;vertical-align:middle;accent-color:#1f3d2b;margin:0 6px 0 0}
#examples button:disabled{opacity:.68}
#scan{width:100%} #scope{display:inline} #removePhoto{color:var(--accent)}
#status:not(:empty){position:sticky;bottom:12px;background:#fffefa;padding:12px;border:1px solid #ac3618;border-radius:10px}
"""
)
js = (ui / "app.js").read_text()
js = swap(
    js,
    "  const photo =",
    "  const result = await res.json()",
    """  if (!$("consent").checked) throw Error("Please confirm consent first.");
  const custom = path === "scan" && data instanceof Blob;
  const res = await fetch("/" + path, {
    method:"POST",headers:{"Content-Type":custom?"image/jpeg":"application/json","X-PlateLens-Consent":custom?"custom-photo-v1":"synthetic-v1"},
    body:custom?data:JSON.stringify(data),signal:AbortSignal.timeout(60000)
  });
""",
)
js = js.replace(
    "const result = await res.json();",
    'const result = await res.json().catch(() => { throw Error("Staging unavailable. Please try again later."); });',
)
js = swap(
    js,
    "function photoClear()",
    "function add(",
    (here / "jpeg.mjs").read_text().replace("export function", "function")
    + (here / "photo.js").read_text(),
)
js = swap(js, "const readPhoto =", "function present(", "")
js = js.replace("Local model offline", "Staging unavailable")

(public / ".assetsignore").write_text("._*\n**/._*\n.DS_Store\n")
(public / "_headers").write_text("""/*
  Content-Security-Policy: default-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex
""")

# Keep staging review controls separate from the local Python app.
html = html.replace('              <p id="clarification"></p>', '')
html = swap(html, 'Correct the list before asking.', '<div id="items">',
    """Check the highlighted ingredient first. Edit its name if needed, confirm it or choose Unsure. Remove incorrect guesses with ×. Add any missing foods. Match each USDA record to how you weighed the food (raw, dry or cooked).</p>
              <div class="omission">
                <b>What main ingredient, if any, is missing?</b>
                <p class="dim">Check the base, filling and sauce. Add anything the photo missed, then confirm it below.</p>
                <button type="button" id="missing">+ Add a missing food</button>
                <label>List review<select id="complete">
                <option value="unsure">Unsure · partial estimate</option>
                <option value="yes">I’ve listed all main ingredients</option>
                </select></label>
              </div>
              <p id="clarification" role="status"></p>
              """)
html = html.replace('+ Add ingredient</button>', '+ Add ingredient</button><button type="button" class="solid" id="estimate">Estimate nutrition</button>')
html = html.replace('<button type="button" class="solid" id="estimate">', """
<div class="omission">
<label>How was it prepared? <span class="dim">Optional</span>
<textarea id="prep" rows="2" maxlength="160" autocomplete="off" placeholder="Describe how it was cooked or assembled. Leave blank if unsure."></textarea></label>
<button type="button" id="rethink">Suggest a dish name</button>
<p class="dim">Uses one AI request with at least two confirmed foods and your note. No second photo upload. This won’t change nutrition.</p>
<div id="suggestion" role="status"></div>
</div><button type="button" class="solid" id="estimate">""")
(public / "index.html").write_text(html)
(public / "style.css").write_text(css + """
.guide{margin:10px 0;max-width:64ch}.guide summary{cursor:pointer;color:var(--accent)}
.omission{background:#f0ecdc;border-radius:12px;padding:14px;margin:12px 0;overflow-wrap:anywhere}
.omission button{white-space:normal;max-width:100%;text-align:left}
.entry small{grid-column:1/-1;padding:6px 0}
.entry.current{background:#fff4dd;outline:2px solid #cb7d32;border-radius:8px;padding:8px}
.entry .review{font-weight:600;margin:5px 0}
.entry :disabled{opacity:.55}
#clarification{font-weight:600;overflow-wrap:anywhere}
#estimate{margin:10px 0;width:100%}
""")
js = js.replace("function add(name = \"\", matches = [])", 'function add(name="", matches=[], uncertain=false, question="")')
js = js.replace('$("items").append(item);', '$("items").append(item); attachReview(item,field,remove,uncertain,question);')
js = js.replace('add(x, data.matches[i])', 'add(x, data.matches[i],data.uncertain?.includes(x),x===data.focus?data.question:"")')
js = js.replace('$("clarification").textContent = data.question;', 'refreshReview();')
js = js.replace('const e = r.evidence;', 'const e = r.evidence; if(e.measure_plate) a.classList.add("estimate");')
js = js.replace('id: +el.querySelector("select").value || null,','review:el.querySelector(".review").value, id: +el.querySelector("select:not(.review)").value || null,')
js = js.replace('      .filter((s) => s.name);', '''      ;
    if(items.some(i=>!i.name)) throw Error("Name or remove blank ingredients.");''')
a = js.index('    const items = [...document')
b = js.index('    historyLog.push',a)
helper = js[a:b].replace('const result = await request("ask", {','return {').replace('    });','    };')
js = js[:a] + '    const result = await request("ask", mealInput(q));\n' + js[b:]
helper=helper.replace('question: q,','question: q, complete: $("complete").value==="yes",')
js=js.replace('function openDesk(data) {','function openDesk(data) { resetOmission();')
js += '\nfunction mealInput(q){\n' + helper + '}\n' + (here/'review.js').read_text()
(public / "app.js").write_text(js)
