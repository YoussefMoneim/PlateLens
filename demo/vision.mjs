import { labels } from "./labels.mjs";
export const expected =
  "16255ef7464e85825fb2cfd14d826ce83137ec0185c0cda247b631f4fe0a7bea";
const side = 224,
  plane = side * side;
export function validate(file) {
  if (
    !["image/webp", "image/png", "image/jpeg"].includes(file.type) ||
    !(file.size > 0 && file.size <= 10485760)
  )
    throw new Error("Choose a JPEG, PNG or WebP file up to 10 MiB.");
}
export function preprocess(rgba) {
  if (rgba.length !== plane * 4) throw new Error("Expected a 224 × 224 crop.");
  const input = new Float32Array(plane * 3);
  const mean = [0.485, 0.456, 0.406],
    std = [0.229, 0.224, 0.225];
  for (let c = 0; c < 3; c++)
    for (let i = 0; i < plane; i++)
      input[c * plane + i] = (rgba[4 * i + c] / 255 - mean[c]) / std[c];
  return input;
}
export function rank(logits) {
  if (logits.length !== labels.length || !logits.every(Number.isFinite))
    throw new Error("Unexpected classifier output");
  const largest = Math.max(...logits),
    exp = Array.from(logits, (v) => Math.exp(v - largest));
  const total = exp.reduce((a, b) => a + b, 0);
  return labels
    .map((name, i) => ({
      name: name.replaceAll("_", " "),
      score: exp[i] / total,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}
let loaded;
async function initialize() {
  const ort = await import("./runtime/ort.wasm.min.mjs");
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = new URL("./runtime/", import.meta.url).href;
  const response = await fetch(
    new URL("./runtime/food.onnx", import.meta.url),
    { signal: AbortSignal.timeout(90000) },
  );
  if (!response.ok) throw new Error("Model unavailable");
  const bytes = await response.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  if (hash !== expected) throw new Error("Unexpected model");
  const session = await ort.InferenceSession.create(bytes, {
    executionProviders: ["wasm"],
  });
  return { ort, session };
}
export async function classify(image) {
  const width = image.naturalWidth,
    height = image.naturalHeight;
  const size = (Math.min(width, height) * side) / 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, side, side);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    image,
    (width - size) / 2,
    (height - size) / 2,
    size,
    size,
    0,
    0,
    side,
    side,
  );
  const rgb = preprocess(ctx.getImageData(0, 0, side, side).data);
  loaded ??= initialize().catch((e) => {
    loaded = null;
    throw e;
  });
  const { ort, session } = await loaded;
  const x = new ort.Tensor("float32", rgb, [1, 3, side, side]);
  const start = performance.now();
  const out = await session.run({ [session.inputNames[0]]: x });
  const ms = Math.round(performance.now() - start);
  return { top: rank(out[session.outputNames[0]].data), ms };
}
