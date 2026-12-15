import test from "node:test";
import assert from "node:assert/strict";
import { labels } from "../demo/labels.mjs";
import { preprocess, rank, validate } from "../demo/vision.mjs";

test("Food-101 order and stable softmax", () => {
  assert.deepEqual(labels, [...new Set(labels)].sort());
  assert.equal(labels.length, 101);
  assert.equal(labels[16], "cheese_plate");
  assert.equal(labels[76], "pizza");
  assert.equal(labels[95], "sushi");
  const z = new Float32Array(101);
  z[95] = 5000;
  z[76] = 4999;
  const top = rank(z);
  assert.equal(top.length, 3);
  assert.equal(top[0].name, "sushi");
  assert.ok(Math.abs(top[0].score - 0.731059) < 0.00001);
  assert.throws(() => rank([NaN]));
  z[8] = Infinity;
  assert.throws(() => rank(z));
});
test("channel first RGB with expected normalization", () => {
  const pixels = new Uint8ClampedArray(224 * 224 * 4);
  pixels.set([255, 128, 0, 255]);
  const x = preprocess(pixels);
  assert.equal(x.length, 3 * 224 * 224);
  assert.ok(Math.abs(x[0] - (1 - 0.485) / 0.229) < 0.00001);
  assert.ok(Math.abs(x[224 * 224] - (128 / 255 - 0.456) / 0.224) < 0.00001);
  assert.ok(Math.abs(x[2 * 224 * 224] + 0.406 / 0.225) < 0.00001);
  assert.throws(() => preprocess([]));
});
test("file type and size limits", () => {
  validate({ type: "image/jpeg", size: 100 });
  for (const file of [
    { type: "text/html", size: 10 },
    { type: "image/png", size: 1e8 },
    { type: "image/jpeg", size: 0 },
  ])
    assert.throws(() => validate(file));
});
