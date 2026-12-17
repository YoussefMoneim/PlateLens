// Accept a bounded single-scan canvas JPEG. Reject EXIF, comments, extra
// application segments and trailing data before invoking Workers AI.
export function validPhoto(b) {
  if (b.length < 40 || b.length > 300000 || b[0] !== 255 || b[1] !== 216)
    return false;
  const word = (i) => b[i] * 256 + b[i + 1];
  let frame = false;
  for (let i = 2; i + 4 < b.length;) {
    if (b[i] !== 255) return false;
    const marker = b[i + 1],
      length = word(i + 2),
      end = i + 2 + length;
    if (length < 2 || end > b.length - 2) return false;
    if (marker === 224) {
      if (
        length !== 16 ||
        String.fromCharCode(...b.subarray(i + 4, i + 9)) !== "JFIF\0"
      )
        return false;
    } else if (marker === 192) {
      const h = word(i + 5),
        w = word(i + 7);
      if (
        frame ||
        length !== 17 ||
        b[i + 4] !== 8 ||
        b[i + 9] !== 3 ||
        Math.min(w, h) < 40 ||
        Math.max(w, h) > 1024
      )
        return false;
      frame = true;
    } else if (marker === 218) {
      if (
        !frame ||
        length !== 12 ||
        end >= b.length - 2 ||
        word(b.length - 2) !== 0xffd9
      )
        return false;
      for (let j = end; j < b.length - 2; j++) {
        if (
          b[j] === 255 &&
          b[j + 1] !== 0 &&
          !(b[j + 1] >= 208 && b[j + 1] <= 215)
        )
          return false;
      }
      return true;
    } else if (![196, 219, 221].includes(marker)) return false;
    i = end;
  }
  return false;
}
