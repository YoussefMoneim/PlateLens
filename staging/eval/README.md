# PlateLens regional photo evaluation · 16 December 2026

## Decision

Keep the current staging prompt. Both versions named only fattoush on the six previously unseen holdout dishes. The extra context increased median request time. This sample cannot establish which prompt works better across cuisines.

| Scout prompt | Development matches | Holdout matches | Holdout median |
|---|---:|---:|---:|
| Current | 1/6 | 1/6 | 1.28 s |
| Visual cues first | 2/6 | untested | — |
| Visual cues + regional hint | 4/6 | 1/6 | 2.25 s |

The regional prompt won on development. Pooling the two splits would overstate the evidence for switching. One regional response for dolma returned HTTP 200 but failed validation. It counts as a miss and its 7.04 s duration is included. [All timings and scores](scores.csv) include six separate staging checks and 30 direct comparisons. The table below shows the direct comparisons. Dish links lead to public source descriptions.

| Split | Reference | Current | Visual cues + region |
|---|---|---|---|
| dev | [hummus](https://commons.wikimedia.org/wiki/File:Hummus_dish.jpg) | Hummus Platter | Hummus |
| dev | [kibbeh](https://commons.wikimedia.org/wiki/File:Kibbe.jpg) | Middle Eastern Plate | Kibbeh |
| dev | [mansaf](https://commons.wikimedia.org/wiki/File:%D8%B7%D8%A8%D9%82_%D9%85%D9%86%D8%B3%D9%81.jpg) | Meat and Rice Bowl | Khash |
| dev | [kunafa](https://commons.wikimedia.org/wiki/File:%D0%9A%D1%83%D0%BD%D0%B0%D1%84%D0%B0.jpg) | Baklava | Kunafeh |
| dev | [tabbouleh](https://commons.wikimedia.org/wiki/File:Tabouleh.jpg) | Salad | Bulgur Salad |
| dev | [ful medames](https://commons.wikimedia.org/wiki/File:Ful_medames.jpg) | Indian Street Food | Ful medames |
| holdout | [fattoush](https://commons.wikimedia.org/wiki/File:Fattoush.JPG) | Fattoush Salad | Fattoush Salad |
| holdout | [maqluba](https://commons.wikimedia.org/wiki/File:Maqluba.jpg) | Meat Rice | Kebbeh |
| holdout | [baklava](https://commons.wikimedia.org/wiki/File:Baklava.jpg) | Meat Pastry | Borek |
| holdout | [mujaddara](https://commons.wikimedia.org/wiki/File:Mujaddara.jpg) | Rice and Onion Dish | Mixed Rice |
| holdout | [dolma grape leaves](https://commons.wikimedia.org/wiki/File:Dolma_with_Grape_Leaves.jpg) | Stuffed Leaves | Invalid response |
| holdout | [kabsa](https://commons.wikimedia.org/wiki/File:Kabsa.jpg) | Chicken Pilaf | Mixed Rice Platter |

## What went wrong

- The mansaf source specifies lamb. The baseline listed pork while also asking whether it was pork. A question cannot undo a guess that has already entered the ingredient list. Baklava was described as meat pastry.
- The baseline found grape leaves, rice and meat for dolma. “Stuffed Leaves” missed the predeclared naming rule. For mujaddara both variants found rice, lentils and onions. Useful food observations can survive naming errors.
- USDA lookup returned results for 36/38 baseline, 26/28 visual and 26/30 regional development terms. On holdout the counts were 26/26 baseline and 18/18 regional, with zero terms from the invalid response. A successful database lookup can still use the wrong ingredient.
- The local 531-recipe index had title matches for four reference names. Replaying baseline ingredients produced two suggestions, both wrong. Shared ingredients led from mujaddara to koshari and from tabbouleh to nasi lemak.
- An exploratory local Qwen3.5 2B pass received only baseline ingredients and the shared regional context. It matched hummus alone (1/12). Some questions were cut short. Both follow-up experiments happened after holdout inspection.

## Next experiment

Separate uncertain ingredients from confirmed ones. Ask one short question about a consequential uncertainty, such as the filling or type of meat. Allow “unsure” and leave unresolved items out of totals with a visible partial-estimate warning. Test this on fresh photos with documented recipes and synthetic answers. Measure unsupported ingredient claims, missing major ingredients, name matches before and after clarification, question count and latency. Include similar-looking dishes from other regions to check for bias.

## Protocol

Twelve new Wikimedia Commons photos, one per dish. All had different source hashes from each other and the nine earlier public examples. These are new tests for PlateLens. Prior exposure during model pretraining is unknown. Source labels identify the intended dish rather than every ingredient in the photograph. A plate may include multiple foods. Tabbouleh in particular has a nonstandard presentation with tuna.

Six development dishes informed selection. Six other dishes were scored once after committing the candidate choice. This is a small, deliberately regional sample. No model was trained. No private images or user conversations were used. The Worker and its public settings stayed unchanged.

1. Freeze source hashes, acceptable spellings, split and preprocessed pixel hashes. The browser uses the deployed custom photo pipeline with POST blocked. Each file gets a neutral name. Model inputs contain JPEG bytes and the test prompt. No source titles, references, filenames, retrieval or prior chat are passed to the model.
2. Test the current staging scan route on the six development inputs. Then compare prompts separately through the authenticated [Workers AI inference API](https://developers.cloudflare.com/workers-ai/models/llama-4-scout-17b-16e-instruct/) on the same Free account. Temperature 0.1, maximum 300 generated tokens, identical JPEGs. Rotate prompt order by image. Request duration includes the network for API comparisons. Staging elapsed values are server-side times.
3. Compare the unchanged prompt, a version requesting observable visual details before a specific local dish name, and the same version with a single shared regional hint. No dish names appear in these instructions. The hint uses known group membership and must be disclosed as additional context.
4. Score the single predicted name field by normalized whole-word alias match. A generic category receives no credit. Review qualifiers manually. The name score does not establish ingredient correctness, religious suitability or nutrition accuracy. Select the stronger alternative on development, favoring the no-context variant on a tie. Freeze choice before running the holdout.
5. Assess how many distinct ingredient strings per image have any search result using the deployed USDA lookup. This is search coverage only. Broad terms and incorrect guesses may also return records.

## Replay

From the project root, the first commands use saved results only. No network or account needed.

```sh
PY=.cache/agency/native/bin/python
"$PY" -B staging/eval/score.py
"$PY" -B staging/eval/test_evaluation.py
export DIST="$PWD/.cache/eval-$(date +%s)/platelens-dist"
"$PY" -B staging/build.py "$DIST"
node staging/eval/coverage.mjs
```

For a fresh evaluation, use a clean copy of the scripts with a fresh output directory, leaving the saved JSONL files and selection untouched. Run fetch.py, then node staging/eval/prepare.mjs. Compare the newly computed .cache/region/pixels.json hashes to pixels.json before inference. Browser JPEG encoders may differ across systems. Never silently replace reference hashes.

The metered sequence is baseline.py (6 staging calls), compare.py dev baseline visual regional (18 calls), select_candidate.py, then compare.py holdout baseline regional (12 calls if regional wins). Run these from the project root with Python. The direct comparison requires W pointing to Wrangler's Node entry point and a temporary login with account and user read and Workers AI access. The CLI credential is used in memory only. Check the free allowance first, respect quotas and log out afterward. All scoring labels live outside deployment. The original source links and hashes are in manifest.json. Images are not committed.

For local recipe replay run `python3 -B staging/eval/retrieval.py` with the existing development recipe cache. For the optional local second pass use `sh staging/eval/local.sh` in a separate copy with the local model cache and no existing local.jsonl. The script requires port 18778 and refuses to overwrite saved results.
