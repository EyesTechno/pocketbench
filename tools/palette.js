// Few colors that look like many: the palette of an image, and the image drawn with it.
// The loops here run for each point of an image, so they avoid making lists.
const MOST = 256;
const EMPTY = -1; // The group of the transparent points.

// Colors that are almost the same share these numbers.
const roughKey = (r, g, b, a) => ((r >> 3) << 15) | ((g >> 3) << 10) | ((b >> 3) << 5) | (a >> 3);
const nearKey = (r, g, b, a) => ((r >> 2) << 16) | ((g >> 2) << 10) | ((b >> 2) << 4) | (a >> 4);
const NEAR_KEYS = 1 << 22;

const average = ([r, g, b, a, count]) => [r / count, g / count, b / count, a / count, count];

// Similar colors together, as [r, g, b, a, how many] on average. The color of a transparent point weighs less.
function gather(pixels) {
  const sums = new Map();
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    const key = alpha ? roughKey(pixels[i], pixels[i + 1], pixels[i + 2], alpha) : EMPTY;
    let sum = sums.get(key);
    if (!sum) {
      sum = [0, 0, 0, 0, 0];
      sums.set(key, sum);
    }
    if (alpha) for (let part = 0; part < 4; part++) sum[part] += pixels[i + part];
    sum[4]++;
  }
  return Array.from(sums.values(), average);
}

// The eye sees green best and blue worst.
const WEIGHT = [3, 4, 2, 3];

// The average color of a group, and in which of its four parts its colors differ most.
function measure(colors) {
  const mean = [0, 0, 0, 0];
  const spread = [0, 0, 0, 0];
  let total = 0;
  for (const color of colors) {
    total += color[4];
    for (let part = 0; part < 4; part++) mean[part] += color[part] * color[4];
  }
  for (let part = 0; part < 4; part++) mean[part] /= total;
  for (const color of colors) {
    for (let part = 0; part < 4; part++) spread[part] += (color[part] - mean[part]) ** 2 * color[4] * WEIGHT[part];
  }
  const axis = spread.indexOf(Math.max(...spread));
  return { colors, mean, total, axis, error: colors.length > 1 ? spread[axis] : 0 };
}

const distance = (color, r, g, b, a) =>
  WEIGHT[0] * (color[0] - r) ** 2 +
  WEIGHT[1] * (color[1] - g) ** 2 +
  WEIGHT[2] * (color[2] - b) ** 2 +
  WEIGHT[3] * (color[3] - a) ** 2;

// The place in the palette of the color that looks most like this one.
function nearest(palette, r, g, b, a) {
  let best = 0;
  let least = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const found = distance(palette[i], r, g, b, a);
    if (found < least) {
      least = found;
      best = i;
    }
  }
  return best;
}

// Splits the colors in up to `size` groups: the one with the largest error through its average, again and again.
function split(colors, size) {
  const groups = [measure(colors)];
  while (groups.length < size) {
    const worst = groups.reduce((best, group) => (group.error > best.error ? group : best));
    if (!worst.error) break;
    const { mean, axis } = worst;
    const low = worst.colors.filter((color) => color[axis] <= mean[axis]);
    const high = worst.colors.filter((color) => color[axis] > mean[axis]);
    if (low.length && high.length) groups.splice(groups.indexOf(worst), 1, measure(low), measure(high));
    else worst.error = 0;
  }
  return groups;
}

// Moves each color of the palette to the middle of the ones that ended up nearest to it.
function center(palette, colors) {
  const sums = palette.map(() => [0, 0, 0, 0, 0]);
  for (const color of colors) {
    const [r, g, b, a, count] = color;
    const sum = sums[nearest(palette, r, g, b, a)];
    for (let part = 0; part < 4; part++) sum[part] += color[part] * count;
    sum[4] += count;
  }
  return sums.filter(([, , , , count]) => count).map(average);
}

// Up to `size` colors, the most used first, as [r, g, b, a, how many].
export function makePalette(pixels, size) {
  const colors = gather(pixels);
  let palette = split(colors, size).map(({ mean, total }) => [...mean, total]);
  for (let round = 0; round < 3; round++) palette = center(palette, colors);
  return palette.map((color) => color.map(Math.round)).sort((a, b) => b[4] - a[4]);
}

// The exact colors when there are 256 or fewer, as in an icon or a simple screenshot. Otherwise nothing.
function exact(pixels) {
  // Each point as one number, which is faster to compare.
  const words = new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.length / 4);
  const places = new Map();
  const drawn = new Uint8Array(words.length);
  let last;
  let place;
  for (let i = 0; i < words.length; i++) {
    if (words[i] !== last) {
      last = words[i];
      place = places.get(last);
      if (place === undefined) {
        if (places.size === MOST) return null;
        place = places.size;
        places.set(last, place);
      }
    }
    drawn[i] = place;
  }
  const palette = Array.from(places.keys(), (word) => [...new Uint8Array(Uint32Array.of(word).buffer)]);
  return { palette, drawn };
}

function toByte(value) {
  if (value < 0) return 0;
  return value > 255 ? 255 : value;
}

// Each point as a place in the palette. What a color misses goes to its neighbors, so that a sky has no stripes.
export function reduce(pixels, width, height) {
  const whole = exact(pixels);
  if (whole) return whole;
  const palette = makePalette(pixels, MOST);
  const drawn = new Uint8Array(width * height);
  // The place of each color that was already looked for.
  const known = new Int16Array(NEAR_KEYS).fill(-1);
  // What this row and the next one have to make up for, with an empty point at each end.
  let now = new Float32Array((width + 2) * 4);
  let next = new Float32Array((width + 2) * 4);
  const spread = (at, missed) => {
    now[at + 4] += missed * 7;
    next[at - 4] += missed * 3;
    next[at] += missed * 5;
    next[at + 4] += missed;
  };
  for (let y = 0; y < height; y++) {
    next.fill(0);
    for (let x = 0; x < width; x++) {
      const point = y * width + x;
      const at = point * 4;
      const debt = (x + 1) * 4;
      const alpha = pixels[at + 3];
      const r = alpha && toByte(pixels[at] + now[debt]);
      const g = alpha && toByte(pixels[at + 1] + now[debt + 1]);
      const b = alpha && toByte(pixels[at + 2] + now[debt + 2]);
      const key = nearKey(r, g, b, alpha);
      if (known[key] < 0) known[key] = nearest(palette, r, g, b, alpha);
      drawn[point] = known[key];
      if (!alpha) continue;
      const color = palette[known[key]];
      // A bit less than what is missing, or a few points would travel far.
      spread(debt, ((r - color[0]) * 0.8) / 16);
      spread(debt + 1, ((g - color[1]) * 0.8) / 16);
      spread(debt + 2, ((b - color[2]) * 0.8) / 16);
    }
    [now, next] = [next, now];
  }
  return { palette, drawn };
}
