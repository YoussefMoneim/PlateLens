# PlateLens

**[Try PlateLens](https://youssefmoneim.github.io/PlateLens/)** · [Replay the original agent workflow](https://youssefmoneim.github.io/PlateLens/demo/) · [Browser checks](test/browser.mjs)

PlateLens asks two different questions: *What dish does this look like?* and *Does a generated recipe actually use what was in the fridge?* The first runs a vision model in the browser. The second checks saved outputs from the original CrewAI project.

## A one-minute walkthrough

1. **Identify a dish.** Compare the sushi and pizza samples or choose your own photo. The browser runs MobileNetV2 via ONNX Runtime Web and shows the top three model scores. No API key or photo upload is needed. The first identification downloads roughly 21 MB of runtime and weights, before compression.
2. **Review agent outputs → Keto fridge.** The chicken recipe calls for garlic, which was absent from the filtered list. Confirm you have garlic and watch the pantry match count change from two to three. No recipe is silently rewritten.
3. **Vegan fridge.** The tofu bowl uses olive oil in the directions but omits it from the ingredient list. Remove the oil from the pantry and see which recipes are affected.
4. **Plated dish.** The example reports 620 kcal. The approximate 4/4/9 calculation from 42 g protein, 38 g carbohydrates and 28 g fat gives 572 kcal. The 48 kcal difference is a reason to check the inputs, not proof of the actual calorie count.

## What runs where

| Component | Execution | Boundary |
| --- | --- | --- |
| [Dish classification](demo/vision.mjs) | Live in the browser, one CPU thread using WebAssembly | One center crop, 101 fixed categories. No ingredient detection or nutrition inference. |
| [Recipe and estimate checks](demo/review.mjs) | Live JavaScript checks over [recorded scenarios](demo/scenarios.mjs) and user changes | Finite vocabulary and aliases. A pantry match does not certify diet or allergy safety. |
| [Agent replay](demo/index.html) | Saved examples with illustrative timing | No provider calls. This is not a log of a new run. |
| [Python prototype](src/crew.py) | Separate Gradio/CrewAI project with watsonx tools | Not deployed or invoked by the public demo. |

The browser app uses a local object URL, a canvas crop and a normalized RGB tensor. Selected image bytes are not submitted, saved by the app or passed to the agent examples. Static assets are served from the same site. If the classifier fails to load or its SHA-256 does not match, the app reports an error rather than returning a stored prediction. Recipe review remains usable.

## Engineering notes

**Model export.** I integrated an existing Food-101 checkpoint, not a model I trained. The upstream ONNX file produced nearly uniform scores on two different photos. I re-exported the trained PyTorch state dictionary instead, verified the graph and compared the outputs with PyTorch. The largest absolute logit difference was below 0.00001 for the two matched input tensors. See [export and verification](demo/README.md). This checks conversion fidelity, not classification accuracy.

**Uncertainty.** The model always ranks food categories, even for unrelated photos. The UI flags a top score below 50% or a top-two gap under 10 percentage points. This is an illustrative review rule, not a calibrated confidence guarantee. Cropping, browser resizing and lighting can affect the ranking. The two sample photos test integration, not model accuracy.

**Original pipeline.** The [recipe tasks](src/config/tasks.yaml) pass a detected ingredient list to a dietary filter, then generate suggestions. The dish-analysis task uses a separate nutrient analysis agent. [Pydantic schemas](src/models.py) describe output structure but cannot ensure that ingredients are grounded or that the numbers agree. The original [Gradio application](app.py) and [tools](src/tools.py) reference a training environment, including a `skills-network` project. Running them elsewhere requires configuring IBM access, available model IDs and CrewAI dependencies. I did not run the paid provider path for this release.

## Run and test the browser app

Use Node 22, npm and a recent Google Chrome for the browser checks. Python is only needed for the optional local server below, not for inference.

```sh
npm ci --ignore-scripts
npm test
npm run build
npm run test:browser
python3 -m http.server 8080 --bind 127.0.0.1 --directory _site
```

Open http://127.0.0.1:8080/. Use localhost or HTTPS rather than opening the main file directly: modules, WebAssembly and the integrity check need a supported browser context. The [workflow](.github/workflows/pages.yml) tests the site on pull requests and publishes an allowlisted `_site` artifact only from `main`. It does not publish user images, Python environments, private data or cloud credentials.

## Credits

- [AlexKoff88’s MobileNetV2 Food-101 model](https://huggingface.co/AlexKoff88/mobilenet_v2_food101/tree/7d05d3878ee7f2aad7ad159018a8e5fdb4953d41) · [Apache 2.0](demo/assets/MobileNet-LICENSE.txt). Change: exported the trained state dictionary to ONNX opset 17. [Training and normalization](https://github.com/AlexKoff88/mobilenetv2_food101/blob/a8d5c3c9003cfd561fa8af3f27bd9ce3f39cea67/train.py) · [Torchvision license](demo/assets/Torchvision-LICENSE.txt).
- [Food-101 class names](https://github.com/alpapado/food-101/blob/fc20c08060a38368f9c04c8e6fafc16af6fc70cd/data/meta/classes.txt), sorted to match [Torchvision’s class indices](https://github.com/pytorch/vision/blob/v0.22.1/torchvision/datasets/food101.py). [ONNX Runtime Web](https://github.com/microsoft/onnxruntime/tree/v1.22.0) · [MIT](demo/assets/ONNX-Runtime-LICENSE.txt).
- [Sushi by Benoît Prieur](https://commons.wikimedia.org/wiki/File:Sushi_from_La_Perle_Sushi_%28take_away%29_-_Caluire-et-Cuire_-_1.JPG) and [pizza by Thomas Schweighofer](https://commons.wikimedia.org/wiki/File:Margherita_PIzza_%28Unsplash%29.jpg) via Wikimedia Commons, CC0. Both resized, re-encoded and stripped of camera metadata.
