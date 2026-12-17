# PlateLens · Workers Free staging

[Open the staging site](https://platelens-staging.platelens-dist.workers.dev/) · [Existing public classifier](https://youssefmoneim.github.io/PlateLens/)

**Current portfolio release · 17 December 2026** · `5e51f91a-d3da-43f6-bcc9-d67c36a575af`. [Preparation test and raw results](eval/prep/README.md). The optional 160-character note accompanies only the explicit dish suggestion, with at least two confirmed foods. It has no effect on USDA calculations. A fresh scan and an optional suggestion cost one inference each. No note is necessary for nutrition or chat. The three-turn release check generated pan instructions, ranked Greek yogurt first for a vegetarian comparison and switched to tofu for a vegan follow-up. A burst limit returned 429 initially. Retrying in the next UTC minute succeeded.

Deployed 16 December 2026 with Wrangler 4.172.1. Initial upload release `87b5efb2-e948-4716-9fdd-f04e1622c04b` (previous gallery-only version `ecdb61fb-f2b4-4b45-ba89-39164ff60d37`). Wrangler registered the account's first workers.dev subdomain, `platelens-dist`. No DNS changes to the GitHub Pages site or billing upgrades. This URL is public and marked noindex. Anyone with the link can try it.

## What runs

1. Choose a photo and consent, then press Analyze. The file picker prepares a local preview and never sends a file automatically. Replacing or removing a photo, or starting another meal, clears consent. Gallery requests use a numeric allowlisted ID. Custom scans send the resized JPEG body with a separate consent header. Both branches pass image bytes to the same [Llama 4 Scout](https://developers.cloudflare.com/workers-ai/models/llama-4-scout-17b-16e-instruct/) call. No caption, filename, expected answer or local model is involved. Synthetic chat is a user instruction. The service cannot independently establish that free-form text is fictional.
2. The Worker searches a generated index of 7,793 [USDA SR Legacy records](https://fdc.nal.usda.gov/download-datasets/). A visitor can change ingredient names, choose food IDs and set weights. The browser sends up to four prior exchanges. The model chooses an action. Rules can require evidence, and the trace distinguishes these steps. The server validates selected IDs and computes totals from per-100 g records. An eligible named option can be ranked by protein per calorie. General advice uses another inference. One scan uses one call, a question uses at most two. No recorded answer fallback.
3. This is a JavaScript Worker with a shared data snapshot and adapted local UI. The Python API, local Qwen server, development recipe index and private caches do not run on Cloudflare. The staging agent executes at most one selected operation per question. It does not reproduce every feature of the local loop.
4. The SQLite-backed [Durable Object](https://developers.cloudflare.com/durable-objects/platform/pricing/) serializes reservations before inference. Caps are 12 attempts per UTC minute and 36 per UTC day per client address, with 80 total daily. These are application limits, distinct from the [10,000 daily neuron allowance](https://developers.cloudflare.com/workers-ai/platform/pricing/). Failed inference attempts count. Shared networks share client budgets. Only counters and daily SHA-256 digests of client IPs are persisted by the application. These digests are pseudonymous. The state rolls over at the next reservation after midnight UTC. Worker observability is disabled. [Provider data terms](https://developers.cloudflare.com/workers-ai/platform/data-usage/) still apply. External links are optional.
5. The browser accepts JPEG, PNG or WebP up to 6 MiB and checks 16 MP after decoding. It redraws pixels at a maximum of 1024 px per side, strips application headers and comments and sends a baseline JPEG up to 300,000 bytes. The Worker checks the origin, consent header, length, JPEG structure and dimensions before inference. This is structural validation, not a complete decoder. Visible sensitive details cannot be removed by metadata stripping. Request limits are 40 bytes for gallery JSON and 20 KB for other JSON. Output token caps are 300 for vision, 70 for planning, 230 for drafting. Results remain provisional. Dietary term checks are incomplete, ingredient guesses can be wrong and advice is not independently fact-checked.

## Custom photo evaluation · 16 December 2026

Three independent Wikimedia Commons photos were excluded from the deployed assets. The Chrome test checks SHA-256 before selecting files, assigns neutral names, checks for zero POSTs before consent and explicit submission, and compares the displayed rows to the real scan response. No personal photos were used. Only synthetic chat was submitted.

| Source | JPEG sent | Model time | Observation |
| --- | ---: | ---: | --- |
| [Ramen, Gkm563, CC0](https://commons.wikimedia.org/wiki/File:Japanese_ramen_bowl_at_Bangkok_restaurant_(278).jpg) | 125,609 bytes | 4.09 s | Pork Ramen. Pork and specific garnishes remain uncertain. A texture question got a dynamic clarification instead of the requested topping. |
| [Falafel, Miansari66, CC0](https://commons.wikimedia.org/wiki/File:Falafel_1.JPG) | 229,108 bytes | 1.60 s on retry | First request returned HTTP 503. The retry called it Herb Balls and proposed meat without evidence. Count as a miss. |
| [Shakshuka, Junbinhuang, CC BY 4.0](https://commons.wikimedia.org/wiki/File:Shakshuka_Dish.jpg) | 218,577 bytes | 2.06 s | Shakshuka. Identified eggs and tomatoes and asked about cilantro versus parsley. |

Times are Worker-reported seconds after upload. Three regression cases cannot establish general accuracy. These tests used Chrome JPEG inputs. Other browsers and input codecs still need coverage. Server probes returned 403 for missing or gallery-only consent, 400 for invalid bytes and 413 for an oversized body. The gallery, mobile layout, dietary flagging and 246/376 kcal edit checks passed again.

## Earlier gallery-only evaluation

Signed-out requests passed TLS, consent denial, invalid ID rejection and all six source JPEG hash checks. The following were observed once per sample and are not an accuracy estimate. They are never read by the app.

| Public sample | Raw name | Observation |
| --- | --- | --- |
| Koshari | Koshari | 4.16 s HTTP. Recognized lentil, chickpea, rice and onion. Missed macaroni. The earlier local model called this gallery photo nasi goreng ayam. |
| Smoothie bowl | Berry Bowl | 1.66 s. Asked about tulips, an unhelpful clarification. |
| Burger and fries | Bacon Cheeseburger | 2.15 s. Suggested bacon, while the source title mentions smoked goose. |
| Pancakes | Pancakes with Raspberries | 2.11 s. Inferred hidden ingredients including eggs and flour. |
| Sushi | Sushi | Chrome displayed salmon, tuna and shrimp as vegetarian conflicts. |
| Pizza | Tomato Pizza | 1.61 s. Returned basil, cheese, crust and tomato. |

The live model chose measure_plate, compare_foods, check_diet and answer in the corresponding tests. Missing grams prompted clarification. Editing 100 g rice plus 100 g lentils to 200 g rice plus 100 g lentils changed the estimate from 246 to 376 kcal in both HTTP and Chrome tests. Vegetarian comparison excluded chicken and ranked Greek yogurt first. A vegan follow-up excluded all three earlier options. The generated oven-free rice suggestion included pan-frying. Chrome passed widths 320, 390 and 1280, reset, no third-party page requests and public-ID-only scan transport.

The dashboard showed 167.24 of 10,000 neurons used today after testing. This is an account-wide snapshot, not a per-scan estimate. This reading predates the custom-upload evaluation. Future work includes expanded held-out testing, better uncertainty handling and parity tests between Python and JS tools.

## Reproduce from the repository root

Use Python 3.11 and Node 22.14 or compatible. The local build reads only the shared UI, public samples and USDA snapshot. It creates a fresh output directory. Keep the generated directory ignored. Run the ten offline tests separately from metered checks. The Worker build needs only Python’s standard library. Use Node 22.14+ and run `npm ci --ignore-scripts` for browser checks. The Python HTTP checks need httpx. See the [local setup](../agent/README.md) for the optional Python environment.

```sh
OUT="$PWD/.cache/cf-preview/$(date +%s)/platelens-dist"
python3 -B staging/build.py "$OUT"
cp staging/test.mjs "$OUT/"
node --test "$OUT/test.mjs"
node --check "$OUT/public/app.js"
(cd "$OUT" && wrangler deploy --dry-run --minify)
# Fetch only these public fixtures, outside the deployable asset directory
mkdir -p .cache/new-public
curl -fsSL 'https://upload.wikimedia.org/wikipedia/commons/7/75/Japanese_ramen_bowl_at_Bangkok_restaurant_%28278%29.jpg' -o .cache/new-public/0.jpg
curl -fsSL 'https://upload.wikimedia.org/wikipedia/commons/c/c8/Falafel_1.JPG' -o .cache/new-public/1.jpg
curl -fsSL 'https://upload.wikimedia.org/wikipedia/commons/e/e3/Shakshuka_Dish.jpg' -o .cache/new-public/2.jpg
DIST="$OUT" node staging/uploads.mjs
# These checks consume the shared staging budget. Space runs across UTC minutes.
node staging/uploads.mjs --live
.cache/agency/native/bin/python -B staging/verify.py
node staging/browser.mjs
```

Deployment is manual from the generated directory with `wrangler deploy --minify` on Workers Free. Check the target account, asset list and quotas before release. Use Wrangler 4.172.1 or a compatible version. Keep account tokens out of the repository and the static bundle.

See the [regional evaluation](eval/README.md) for 12 additional public food photos, prompt comparisons, failure analysis and saved predictions. These fixtures stay outside the Worker build.

## Ingredient review · 16 December 2026

Previous staging version `efdf569d-5c1e-4991-bab9-778e67a74918`. Synthetic HTTP checks passed on the final deployment.

Every ingredient starts pending. The vision prompt requests ambiguous names, one priority ingredient and a question. The Worker checks that the focus belongs to the list and the question refers to that name. If it cannot link the question, it uses a general review prompt. The trace identifies the source. This is a priority signal, not calibrated confidence. The user answers through structured edits, confirmation, removal or Unsure. Chat cannot silently confirm an ingredient. Editing the name resets the decision, USDA selection and weight. The UI clears old totals when ingredients or portions change.

Both chat totals and POST /estimate require review. The direct button uses no model call. Pending items block totals, unsure items are explicitly excluded and an empty confirmed list cannot yield a zero-calorie meal. USDA selection and positive grams are required. The server validates the submitted state and record association. It does not retain scans or independently verify user assertions. Omitted ingredients and incorrect preparation choices can still distort estimates.

### New public photos

| Public source | Live Scout on staging | Local Qwen3.5 2B with the same Worker code |
|---|---|---|
| [Moroccan couscous](https://commons.wikimedia.org/wiki/File:MoroccanCouscous.jpg) | Scan failed, retry quota-limited | Called it tagine, found couscous, asked whether meat was lamb or beef |
| [Manakish](https://commons.wikimedia.org/wiki/File:Manakish_Za%27atar.jpg) | “Manawisch”, bread, sesame, oregano. Asked “Is the bread pita?” | Asked about vegetable type, proposed several unsupported ingredients |
| [Menemen in a sahan](https://commons.wikimedia.org/wiki/File:Menemen_in_a_sahan.jpg) | Quota-limited | Tomato-based curry, generic tomato review |
| [Turkish egg dish](https://commons.wikimedia.org/wiki/File:Turkish_egg_dish_Menemen.jpg) | Quota-limited | Tomato and herb stew, generic tomato review |

The live browser check ran on d48a181b-956f-49c8-86e4-1757891b2b30 before the final wording and question-source update. One live completion and four local completions passed consent, pending chat, missing portions, synthetic 100 g partial total, edit invalidation and 390 px layout checks. Local inference used loopback llama.cpp with JSON mode and a test budget. Cloudflare did not run these local scans. The first available database match was selected by the test only to verify arithmetic. Dry couscous and commercial bread illustrate why this cannot measure real calories. The UI never automatically selects a record. Both local menemen scans missed egg. A binary question may also assume the wrong alternatives. Users can enter a different food or leave it out.

### Replay

Run from the root after building DIST as above. Public images stay outside deployment. The test verifies SHA-256 before opening a browser. Live testing consumes up to four reservations and should wait for free quota.

```sh
mkdir -p .cache/clarify
curl -fsSL https://upload.wikimedia.org/wikipedia/commons/6/67/MoroccanCouscous.jpg -o .cache/clarify/0.jpg
curl -fsSL https://upload.wikimedia.org/wikipedia/commons/7/70/Manakish_Za%27atar.jpg -o .cache/clarify/1.jpg
curl -fsSL https://upload.wikimedia.org/wikipedia/commons/d/dd/Menemen_in_a_sahan.jpg -o .cache/clarify/2.jpg
curl -fsSL https://upload.wikimedia.org/wikipedia/commons/e/e7/Turkish_egg_dish_Menemen.jpg -o .cache/clarify/3.jpg
DIST="$OUT" sh staging/clarify-local.sh
.cache/agency/native/bin/python -B staging/verify_review.py
node staging/clarify.mjs --live
```

## 17 December · Missing ingredient review

Previous staging version `bf9bcfec-ab63-4031-b6ac-4d169711b26e`. The server marks estimates partial unless the list is explicitly complete and no foods were skipped. POST /reconsider uses one additional budgeted text call capped at 80 output tokens and cannot update USDA portions. Scan failures include a coarse stage field without upstream model content. [Results and reproduction](eval/2026-12-17/omissions.md).
