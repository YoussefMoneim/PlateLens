// This code runs in the browser only. Never send the File or its name.
const samples = [...document.querySelectorAll("#examples button")];
let prepared = null,
  selection = 0;
function allow() {
  $("scan").disabled = !prepared || !$("consent").checked;
  for (const btn of samples)
    btn.disabled = !$("consent").checked || Boolean(prepared);
}
function discard() {
  selection++;
  if (prepared) URL.revokeObjectURL(uri);
  prepared = uri = null;
  for (const id of ["thumb", "image"]) {
    $(id).hidden = true;
    $(id).removeAttribute("src");
  }
  $("file").value = "";
  $("pick").hidden = false;
  $("removePhoto").hidden = true;
  $("consent").checked = false;
  $("scope").textContent = "the selected public sample";
  allow();
  note("");
}
$("consent").onchange = allow;
$("removePhoto").onclick = discard;
$("file").onchange = async () => {
  const file = $("file").files[0];
  if (!file) return;
  discard();
  const current = selection;
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 6 * 1024 * 1024
  ) {
    note("Choose a JPEG, PNG or WebP up to 6 MiB.");
    return;
  }
  note("Preparing a preview on this device…");
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    if (current !== selection) return;
    if (
      bitmap.width * bitmap.height > 16000000 ||
      Math.min(bitmap.width, bitmap.height) < 40
    ) {
      note(
        "Choose a photo up to 16 megapixels with both sides at least 40 pixels.",
      );
      return;
    }
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    if (Math.min(canvas.width, canvas.height) < 40) throw Error();
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.86, 0.7, 0.5, 0.34]) {
      const jpg = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (current !== selection) return;
      if (jpg?.type === "image/jpeg" && jpg.size <= 300000) {
        const pixels = stripHeaders(new Uint8Array(await jpg.arrayBuffer()));
        if (current !== selection) return;
        if (!validPhoto(pixels)) throw Error();
        prepared = new Blob([pixels], { type: "image/jpeg" });
        break;
      }
    }
    if (!prepared) throw Error();
    $("consent").checked = false;
    $("scope").textContent = "this resized photo";
    uri = URL.createObjectURL(prepared);
    $("image").src = uri;
    $("image").hidden = false;
    $("pick").hidden = true;
    $("removePhoto").hidden = false;
    allow();
    note(
      "Preview only · Nothing uploaded. Consent and choose Analyze to send this photo.",
    );
  } catch {
    if (current === selection)
      note("I couldn't prepare this image. Try a smaller, valid food photo.");
  } finally {
    bitmap?.close();
  }
};
function scanPhoto(body, preview) {
  // Invalidate an in-flight local decode before a gallery request.
  selection++;
  return busy("Analyzing the photo with Cloudflare Workers AI…", async () => {
    const data = await request("scan", body);
    if (!data.food_detected)
      throw Error(
        "I couldn’t identify food. Try a closer, clearer meal photo.",
      );
    uri = preview;
    openDesk(data);
  });
}
$("scan").onclick = () => prepared && scanPhoto(prepared, uri);
samples.forEach((btn, i) => {
  btn.onclick = () =>
    scanPhoto({ sample: i + 1 }, btn.querySelector("img").src);
});
$("reset").onclick = () => {
  clear();
  discard();
  $("prep").value = "";
  $("suggestion").replaceChildren();
  $("dish").value = "";
  $("items").replaceChildren();
  $("why").replaceChildren();
  $("clarification").textContent = "";
  $("desk").hidden = true;
  $("start").hidden = false;
  $("diet").value = "none";
  window.scrollTo(0, 0);
};
discard();

// Canvas encoders can add ICC profiles. Keep only the image coding segments.
function stripHeaders(bytes) {
  const result = new Uint8Array(bytes.length);
  result.set(bytes.subarray(0, 2));
  let offset = 2;
  for (let i = 2; i + 4 < bytes.length;) {
    if (bytes[i] !== 255) throw Error();
    const tag = bytes[i + 1];
    if (tag === 218) {
      result.set(bytes.subarray(i), offset);
      return result.subarray(0, offset + bytes.length - i);
    }
    const length = bytes[i + 2] * 256 + bytes[i + 3],
      end = i + 2 + length;
    if (length < 2 || end > bytes.length) throw Error();
    if (!(tag >= 224 && tag <= 239) && tag !== 254) {
      result.set(bytes.subarray(i, end), offset);
      offset += end - i;
    }
    i = end;
  }
  throw Error();
}
