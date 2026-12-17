# PlateLens retry · 17 December 2026

After the quota reset, ran `/usr/local/bin/node staging/clarify.mjs --live --retry` once on Workers Free. The harness verified source hashes, used neutral filenames and sent three resized public images to staging. No quota message, private photos, billing changes, deployments or extra scans. [Live output](scout.jsonl) and [prior local baseline](../../README.md#new-public-photos).

| Public photo | Scout on staging | Earlier Qwen | Offline Qwen candidate |
|---|---|---|---|
| [Moroccan couscous](https://commons.wikimedia.org/wiki/File:MoroccanCouscous.jpg) | Analysis failed again | Tagine, found couscous | Couscous Stew, found couscous |
| [Menemen in a sahan](https://commons.wikimedia.org/wiki/File:Menemen_in_a_sahan.jpg) | Tomato Stew, 1.44 s | Tomato-based curry | Tomato-based curry or chutney |
| [Turkish egg dish](https://commons.wikimedia.org/wiki/File:Turkish_egg_dish_Menemen.jpg) | Turkish stew, 1.34 s | Tomato and Herb Stew | Biryani |

Scout returned two usable scans out of three. Neither named the dish or included egg. The two responses listed tomatoes and peppers, then tomato and parsley. Herb species remains unverified. Photo labels are not exhaustive recipe annotations. The couscous failure is excluded from accuracy. The public error conflates provider, response parsing and validation failures. A safe stage-specific error code would help diagnose it without storing requests or model output.

Both successful live scans used the general tomato confirmation template. No question addressed a missing main ingredient. The browser tests passed pending review, missing portions, partial calculation and clearing after edits. Both selected USDA 170457 for a synthetic 100 g tomato check. The 18 kcal result only checks arithmetic.

## Offline experiment

The [regional comparison](../README.md) found no holdout gain from adding a region. Instead, [offline.sh](offline.sh) prompts Qwen3.5 2B to describe structure and separate the base or binder from sauce and garnish. Run `sh staging/eval/2026-12-17/offline.sh` from the repository root with the existing public fixtures and native caches. It uses a temporary build, local llama.cpp and the browser harness. No dish examples or source labels enter inference.

[Outputs](qwen-candidate.jsonl) show one improved name, with an unverified stew qualifier. No egg detection on either menemen. The candidate added unsupported possibilities including oil or ghee on the first and rice and meat on the second. All three questions used the general review rule. Median local scan time was 9.67 s versus 7.61 s previously. These are single runs on previously inspected examples. No evidence of general improvement or transfer to Scout.

Keep staging unchanged. The current question validator requires a named detected ingredient, which can suppress useful questions about omissions. Next, test a separate open question about missing main components, allow an unsure answer, then re-evaluate the dish using only confirmed additions. Use fresh mixed dishes with documented recipes and similar-looking controls. Measure ingredient recall, unsupported claims and name accuracy before and after one answer, with latency and model calls reported separately.
