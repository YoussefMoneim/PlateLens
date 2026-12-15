import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm } from "node:fs/promises";
import { expected } from "../demo/vision.mjs";
const model = "demo/assets/food101.onnx";
const bytes = await readFile(model);
if (createHash("sha256").update(bytes).digest("hex") !== expected)
  throw new Error(
    "Unexpected model SHA-256. Restore the tracked export or verify a new conversion.",
  );
await rm("_site", { recursive: true, force: true });
await mkdir("_site/demo/runtime", { recursive: true });
await mkdir("_site/demo/assets");
const files = [
  "index.html",
  "demo/index.html",
  "demo/labels.mjs",
  "demo/review.mjs",
  "demo/scenarios.mjs",
  "demo/vision.mjs",
  "demo/app.mjs",
  "demo/style.css",
  ...[
    "pizza.jpg",
    "sushi.jpg",
    "ONNX-Runtime-LICENSE.txt",
    "MobileNet-LICENSE.txt",
    "Torchvision-LICENSE.txt",
  ].map((f) => "demo/assets/" + f),
];
for (const file of files) await copyFile(file, "_site/" + file);
for (const name of [
  "ort.wasm.min.mjs",
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm",
]) {
  await copyFile(
    "node_modules/onnxruntime-web/dist/" + name,
    "_site/demo/runtime/" + name,
  );
}
await copyFile(model, "_site/demo/runtime/food.onnx");
console.log("Built standalone site with verified Food-101 model:", expected);
