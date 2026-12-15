# PlateLens · model and replay notes

The [main site](https://youssefmoneim.github.io/PlateLens/) runs dish classification and deterministic review in the browser. `/demo/` preserves the recorded CrewAI walkthrough. It needs no service account. Neither page requests IBM credentials. See the [root README](../README.md) for the build, limitations and attributions.

## Re-exporting the model (optional)

The browser build uses the tracked `assets/food101.onnx` and checks its SHA-256. For a new conversion, use an isolated Python 3.11 environment with torch 2.7.1, torchvision 0.22.1, numpy 1.26.4, onnx 1.17.0 and protobuf 5.29.5. From the repository root:

```sh
mkdir -p .cache
curl -fL 'https://huggingface.co/AlexKoff88/mobilenet_v2_food101/resolve/7d05d3878ee7f2aad7ad159018a8e5fdb4953d41/pytorch_model.bin' -o .cache/food.bin
python scripts/export_model.py
```

This explicitly regenerates the tracked export. The script checks the source digest, loads only the weights using the PyTorch restricted loader, removes the distributed-training prefix, enforces a strict state match, sets eval mode and checks the ONNX graph. Conversion tools can change the binary hash; never change the expected hash in `vision.mjs` without testing the new export.

For the conversion check I made one RGB tensor per sample: center-fit to 256 square with Pillow, crop the central 224 square, scale by 255, normalize with the training mean and standard deviation and transpose to float32 NCHW. I passed identical bytes to PyTorch and ONNX Runtime Web and compared all logits before softmax. The browser uses canvas resampling, so the end-to-end tests check meaningful ranks and uncertainty rather than asserting identical percentages on different platforms.

## What the tests exercise

- Unit tests: label order, stable softmax, RGB normalization, invalid files, missing ingredients, ingredients mentioned only in instructions, filter exclusions and arithmetic.
- End-to-end: real sample inference, selecting a local file with no additional network requests once the model is warm, a broken image, a blocked model request, review corrections, reset, narrow widths and the existing replay.
- Not tested here: provider access, accuracy on a representative dataset, allergy safety, clinical nutrition or free-form recipe parsing.
