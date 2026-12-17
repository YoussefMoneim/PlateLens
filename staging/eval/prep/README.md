# Can cooking method distinguish similar dishes?

17 December 2026 · PlateLens v1 · Cloudflare deployment 5e51f91a-d3da-43f6-bcc9-d67c36a575af

**No additional names were recovered by the preparation note.** Keep the question optional. The second pass costs one inference whether the user provides the note or leaves it blank. It never edits ingredients or selects USDA records.

| Public photo and source | Scout vision | Confirmed foods | Same foods + method |
|---|---|---|---|
| [Baba ghanoush](https://commons.wikimedia.org/wiki/File:Baba_Gonoush.JPG) | Baba Ghanoush | Baba Ghanoush | Baba Ghanoush |
| [Hummus](https://commons.wikimedia.org/wiki/File:Hummus_with_Olive_Oil.jpg) | Hummus | Hummus | Hummus |
| [Chicken kabsa](https://commons.wikimedia.org/wiki/File:Chicken_Kabsa.jpg) | Chicken Rice | Chicken Biryani | Jollof Rice |
| [Chicken biryani](https://commons.wikimedia.org/wiki/File:Chicken_biryani.JPG) | Egg Rice | Chicken Biryani | Biryani |

Scout missed eggplant in the first dip and suggested mushroom. A name match cannot verify ingredients. Both rice tests supplied chicken, rice and spices. A broth absorption note and a layering and steaming note produced different predictions. Only the latter matched its reference. The ingredient-only answer was the same for both. A correct guess on one of two indistinguishable inputs is weak evidence.

| Model | Photo | Foods | Foods + method | Median elapsed seconds in that order |
|---|---:|---:|---:|---|
| Scout on Workers Free | 2/4 | 3/4 | 3/4 | 1.91 / 0.54 / 0.88 |
| Qwen3.5 2B on local llama.cpp | 2/4 | 0/4 | 0/4 | 7.81 / 0.48 / 0.54 |

These four public images were new to this evaluation. Prior model exposure is unknown. Both dip references and kabsa had appeared in previous tests with other photos. Biryani is a cross-regional comparison. The source pages establish dish labels. The reviewer inputs are synthetic plausible descriptions, not verified recipes. We replaced scan rows with the same fixed review inputs for both models and alternated the order of the text calls across photos. Neither the photo nor a reference dish name was passed to the text model. The two text variants are the paired experiment. Comparing them to vision also changes the available evidence. One sample per condition cannot establish general accuracy.

The [test inputs](cases.json) and [scoring code](score.py) stay outside deployed assets. Read the [Scout](scout.jsonl) and [Qwen](qwen.jsonl) responses. Elapsed values exclude browser upload and reviewer time. Chrome checks included preparation edits, clearing stale suggestions, retention of the original dish, blocked premature estimates and overflow checks at 320, 390 and 1280 pixels.

## Reproduce

Run `python3 -B staging/eval/prep/score.py` offline. For a fresh comparison fetch the four public source URLs from cases.json into .cache/prep/0.jpg through 3.jpg in order. Chrome tests verify SHA-256 before use. Use the build instructions in [staging](../../README.md). Local testing requires the Qwen cache. The live test uses up to 12 budgeted calls. Keep saved logs separate.

```sh
DIST="$OUT" sh staging/clarify-local.sh --prep
node staging/clarify.mjs --live --prep
```
