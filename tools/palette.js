// Few colors that look like many: the palette of an image, and the image drawn with it.
const NEAR = (r, g, b, a) => ((r >> 2) << 16) | ((g >> 2) << 10) | ((b >> 2) << 4) | (a >> 4);

// Similar colors together, as [r, g, b, a, how many] on average. The color of a transparent point weighs less.
function gather(pixels) {
  const sums = new Map();
  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3], key = a ? ((pixels[i] >> 3) << 15) | ((pixels[i + 1] >> 3) << 10) | ((pixels[i + 2] >> 3) << 5) | (a >> 3) : -1;
    let sum = sums.get(key);
    if (!sum) sums.set(key, sum = [0, 0, 0, 0, 0]);
    if (a) { sum[0] += pixels[i]; sum[1] += pixels[i + 1]; sum[2] += pixels[i + 2]; sum[3] += a; }
    sum[4]++;
  }
  return Array.from(sums.values(), ([r, g, b, a, n]) => [r / n, g / n, b / n, a / n, n]);
}

// The eye sees green best and blue worst.
const WEIGHT = [3, 4, 2, 3];
function measure(colors) {
  const mean = [0, 0, 0, 0], spread = [0, 0, 0, 0];
  let total = 0;
  for (const c of colors) { total += c[4]; for (let k = 0; k < 4; k++) mean[k] += c[k] * c[4]; }
  for (let k = 0; k < 4; k++) mean[k] /= total;
  for (const c of colors) for (let k = 0; k < 4; k++) spread[k] += (c[k] - mean[k]) ** 2 * c[4] * WEIGHT[k];
  const axis = spread.indexOf(Math.max(...spread));
  return { colors, mean, total, axis, error: colors.length > 1 ? spread[axis] : 0 };
}

const distance = (p, r, g, b, a) => WEIGHT[0] * (p[0] - r) ** 2 + WEIGHT[1] * (p[1] - g) ** 2 + WEIGHT[2] * (p[2] - b) ** 2 + WEIGHT[3] * (p[3] - a) ** 2;
function nearest(palette, r, g, b, a) {
  let best = 0, least = Infinity;
  for (let i = 0; i < palette.length; i++) { const d = distance(palette[i], r, g, b, a); if (d < least) { least = d; best = i; } }
  return best;
}

// Up to `size` colors, the most used first, as [r, g, b, a, how many].
export function makePalette(pixels, size) {
  const colors = gather(pixels), boxes = [measure(colors)];
  // Splits the group with the largest error through its average, again and again.
  while (boxes.length < size) {
    const at = boxes.reduce((best, box, i) => (box.error > boxes[best].error ? i : best), 0), { colors, mean, axis, error } = boxes[at];
    if (!error) break;
    const low = colors.filter((c) => c[axis] <= mean[axis]), high = colors.filter((c) => c[axis] > mean[axis]);
    if (!low.length || !high.length) { boxes[at].error = 0; continue; }
    boxes.splice(at, 1, measure(low), measure(high));
  }
  let palette = boxes.map(({ mean, total }) => [...mean, total]);
  // Moves each color to the middle of the ones that ended up nearest to it.
  for (let round = 0; round < 3; round++) {
    const sums = palette.map(() => [0, 0, 0, 0, 0]);
    for (const c of colors) { const sum = sums[nearest(palette, c[0], c[1], c[2], c[3])]; for (let k = 0; k < 4; k++) sum[k] += c[k] * c[4]; sum[4] += c[4]; }
    palette = sums.filter((s) => s[4]).map((s) => [s[0] / s[4], s[1] / s[4], s[2] / s[4], s[3] / s[4], s[4]]);
  }
  return palette.map((c) => c.map(Math.round)).sort((a, b) => b[4] - a[4]);
}

// The exact colors when there are 256 or fewer, as in an icon or a simple screenshot. Otherwise nothing.
function exact(pixels) {
  const words = new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.length / 4), found = new Map(), drawn = new Uint8Array(words.length);
  let last, same = 0;
  for (let i = 0; i < words.length; i++) {
    if (words[i] !== last || !i) {
      last = words[i]; same = found.get(last);
      if (same === undefined) { if (found.size === 256) return null; found.set(last, same = found.size); }
    }
    drawn[i] = same;
  }
  const palette = Array.from(found.keys(), (word) => [...new Uint8Array(Uint32Array.of(word).buffer)]);
  return { palette, drawn };
}

// Each point as a place in the palette. What a color misses goes to its neighbors, so that a sky has no stripes.
export function reduce(pixels, width, height) {
  const whole = exact(pixels);
  if (whole) return whole;
  const palette = makePalette(pixels, 256), drawn = new Uint8Array(width * height), known = new Int16Array(1 << 22).fill(-1);
  let now = new Float32Array((width + 2) * 4), next = new Float32Array((width + 2) * 4);
  const fit = (n) => (n < 0 ? 0 : n > 255 ? 255 : n);
  for (let y = 0; y < height; y++) {
    next.fill(0);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, e = (x + 1) * 4, a = pixels[i + 3];
      const r = fit(pixels[i] + now[e]), g = fit(pixels[i + 1] + now[e + 1]), b = fit(pixels[i + 2] + now[e + 2]), key = a ? NEAR(r, g, b, a) : 0;
      if (known[key] < 0) known[key] = a ? nearest(palette, r, g, b, a) : nearest(palette, 0, 0, 0, 0);
      const at = known[key], p = palette[at];
      drawn[y * width + x] = at;
      if (!a) continue;
      for (let k = 0; k < 3; k++) {
        const miss = ((k === 0 ? r : k === 1 ? g : b) - p[k]) * 0.8 / 16;
        now[e + 4 + k] += miss * 7; next[e - 4 + k] += miss * 3; next[e + k] += miss * 5; next[e + 4 + k] += miss;
      }
    }
    [now, next] = [next, now];
  }
  return { palette, drawn };
}
