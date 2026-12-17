# Missing ingredients · 17 December 2026

Staging version bf9bcfec-ab63-4031-b6ac-4d169711b26e. The open question is a fixed review control for every scan. The optional dish suggestion uses one real text inference on at least two distinct confirmed food names. No photo, original dish, review history or source label is supplied to that inference. Users explicitly choose whether to adopt it. Ingredient changes clear the suggestion. Possible omissions default to a partial estimate. Review status is user reported. Accuracy of names and actual quantities is still uncertain.

## Public Chrome run

| Source | Scout scan | After synthetic review | Extra preparation detail |
|---|---|---|---|
| [Shakshuka](https://commons.wikimedia.org/wiki/File:Shakshuka_011.jpg) | Shakshuka | Shakshuka | Shakshuka |
| [Huevos rancheros](https://commons.wikimedia.org/wiki/File:Huevos_rancheros.jpg) | Tortilla Tops | Breakfast Tacos | Huevos Rancheros |
| [Menemen in a sahan](https://commons.wikimedia.org/wiki/File:Menemen_in_a_sahan.jpg) | Tomato Stew | Shakshuka | Shakshuka |
| [Turkish egg dish](https://commons.wikimedia.org/wiki/File:Turkish_egg_dish_Menemen.jpg) | Turkish stew | Shakshuka | Shakshuka |

The first two images were new. The last two were prior failures. A third potential new photo exceeded both upload limits and was excluded before testing. Each scan used neutral filenames and checked hashes. Four scans and four text requests completed. Median Worker time was 2.43 seconds for scanning and 0.49 seconds for the suggestion, excluding review time. Pending calorie requests stayed blocked. The tests checked that adoption was explicit, editing removed the suggestion and the page fit 390 px.

The synthetic reviewer confirmed a subset of plausible components, marked others unsure and supplied eggs where missing. This is test input only. The correction restored egg in the two menemen lists. Scout itself detected egg in 2/4. Exact dish names remained 1/4. The separate four-call preparation probe used richer synthetic descriptions after seeing results and reached 2/4. These are hypotheses about preparation, not verified recipes. This small related sample cannot establish a general gain.

Local Qwen detected eggs in the same two images, went from 1/4 to 0/4 names after review, and dropped a correct shakshuka label. Keep the original visible. Evaluate a separate optional preparation field on fresh dishes so descriptive text never interferes with USDA search. Include similar-looking dishes and score missing ingredients independently.

## Replay

See [Scout](omission-scout.jsonl), [local Qwen](omission-qwen.jsonl) and [preparation probe](preparation.jsonl). From the repository root use the [build and original menemen fixtures](../../README.md). Then run the following with sufficient free quota. The preparation script refuses to overwrite saved results. Run a copy in an empty directory.

```sh
mkdir -p .cache/omission
curl -fsSL https://upload.wikimedia.org/wikipedia/commons/6/6b/Shakshuka_011.jpg -o .cache/omission/0.jpg
curl -fsSL https://upload.wikimedia.org/wikipedia/commons/3/3a/Huevos_rancheros.jpg -o .cache/omission/2.jpg
DIST="$OUT" sh staging/clarify-local.sh --omission
node staging/clarify.mjs --live --omission
```
