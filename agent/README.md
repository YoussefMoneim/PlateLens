# PlateLens · local agent preview

The [live demo](https://platelens-staging.platelens-dist.workers.dev/) runs on Cloudflare. This separate local implementation uses FastAPI and Qwen on macOS. To open it after stopping the servers, run `./agent/launch.command` from the repository, or open that file in Finder. The launcher needs the local setup below. Stop it with Control-C in its terminal. Check `http://127.0.0.1:18779/health` for model readiness. No service listens outside loopback by design. Do not expose this server to the internet.

## Try it

Select any of the six [credited examples](samples/CREDITS.txt) to run the same scan as a local upload. Only JPEG bytes are submitted, not the filename, caption or an answer key. Test with `node agent/examples.mjs` while the server is running. The test compares the request-body hashes with the images served, checks that the interface uses the live responses, and verifies reset and mobile layout. It does not require correct predictions. A second photograph of the same dish can yield different ingredients or a wrong name.

Use a JPEG, PNG or WebP up to 6 MiB and 16 megapixels. The model receives a resized, re-encoded image. It proposes components, a tentative name and a question. Correct any wrong ingredients and preparation variants. Choose a preference if appropriate. You can ask a question before weighing anything. For a meal total, explicitly select each USDA match in the dropdown and enter its weight in grams. Re-ask after any edit. The app calculates from the entered weights, not from an inferred serving size.

The same model routes questions to a bounded set of local functions. Comparison searches nutrition records, the dietary tool flags common terms and the portion tool calculates totals. A deterministic check can require evidence even if the model opts to answer directly. Tool activity distinguishes those cases. A second model decision can use the first result; the loop stops after at most two tool actions. A final draft can be retried once. The interface renders exact numbers from tools instead of trusting generated numbers. The most recent four turns are sent from the tab. Start a new meal to clear context. Follow-ups use the reviewed ingredient list, not another inspection of the original pixels.

## What is and is not verified

This is an experimental assistant, not a clinical service. A photo cannot verify hidden ingredients or allergens. Model words, including dish names and substitutions, can be wrong. The English preference screen is incomplete. Generic food names can refer to different preparation methods: check the linked records. The optional retrieval step suggests a recipe only for a unique best overlap of three or more distinct indexed terms. It does not establish a dish's identity. Development examples are regression tests. Use fresh photos to measure accuracy.

The data file is derived from USDA FoodData Central SR Legacy (April 2018), with food identifiers, descriptions and energy, protein, carbohydrate and fat per 100 g.[5][6] `import_foods.py` expects the official archive at `.cache/agency/usda.zip` and checks the original hash. The optional educational index uses only predefined staple searches against TheMealDB, never the visitor's image, question or detected terms.[8][11][12] It stays in the ignored development cache. Review production permissions before any public use; leave that integration out of a public build unless cleared.

## Local reproduction (Mac arm64)

From the repository root, install the isolated environment with `uv venv --python /opt/homebrew/bin/python3.11 .cache/agency/native` and `uv pip install --python .cache/agency/native/bin/python -r agent/requirements.txt`. For the prototype the launcher expects the following verified files under `.cache/agency/`:

- Qwen3.5 2B Q4_K_M as `model.gguf` and its F16 multimodal projector as `vision.gguf`, from the pinned revision.[13]
- `llama-b13267/llama-server` with the accompanying libraries from the macOS arm64 build.[14]

Run `.cache/agency/native/bin/python agent/recipe_index.py` to populate the local educational reference cache. Run `.cache/agency/native/bin/python -m pytest -q agent/test_agent.py` with this cache. For the browser integration install the repo's existing npm lockfile (`npm ci --ignore-scripts`), start the servers and use `node agent/browser.mjs` in another shell. Use a public fixture for the optional `PLATE_TEST_IMAGE`. The browser test writes private screenshots in `.cache/agency`, not in the app. Never include `.cache` in releases.

The local throttle is single-process. See the [Worker architecture](../staging/README.md) for the public version and its limits.
## Sources

[5] https://fdc.nal.usda.gov/download-datasets
[6] https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
[8] https://www.themealdb.com/api.php
[11] https://www.themealdb.com/AGENTS.md
[12] https://www.themealdb.com/terms_of_use.php
[13] https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/tree/f6d5376be1edb4d416d56da11e5397a961aca8ae
[14] https://github.com/ggml-org/llama.cpp/releases/tag/b13267
