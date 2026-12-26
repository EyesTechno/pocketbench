// The geometry of a crop, without a page. A box is the part to keep, { x, y, width, height } in whole pixels of the
// image as it is seen. A view says how it is seen: first flipped or not, and then turned `turns` quarters clockwise.

const clamp = (value, least, most) => Math.min(most, Math.max(least, value));

export const FIRST_VIEW = { turns: 0, isFlipped: false };

// Each change of the view: `view` gives the new one, and `box` the same part of the image in it.
export const CHANGES = {
  turnLeft: {
    view: ({ turns, isFlipped }) => ({ turns: (turns + 3) % 4, isFlipped }),
    box: ({ x, y, width, height }, size) => ({ x: y, y: size.width - x - width, width: height, height: width }),
  },
  turnRight: {
    view: ({ turns, isFlipped }) => ({ turns: (turns + 1) % 4, isFlipped }),
    box: ({ x, y, width, height }, size) => ({ x: size.height - y - height, y: x, width: height, height: width }),
  },
  // A flip after a turn is the same as a flip before the opposite turn.
  flipAcross: {
    view: ({ turns, isFlipped }) => ({ turns: (4 - turns) % 4, isFlipped: !isFlipped }),
    box: (box, size) => ({ ...box, x: size.width - box.x - box.width }),
  },
  flipDown: {
    view: ({ turns, isFlipped }) => ({ turns: (6 - turns) % 4, isFlipped: !isFlipped }),
    box: (box, size) => ({ ...box, y: size.height - box.y - box.height }),
  },
};

// The size of an image in a view.
export const sizeIn = ({ turns }, { width, height }) =>
  turns % 2 ? { width: height, height: width } : { width, height };

// What a canvas needs to draw the image in a view, as the six numbers of setTransform. They are whole, so that no
// point gets blurred.
export function matrixOf({ turns, isFlipped }, { width, height }) {
  const cosine = [1, 0, -1, 0][turns];
  const sine = [0, 1, 0, -1][turns];
  const mirror = isFlipped ? -1 : 1;
  const [a, b, c, d] = [cosine * mirror, sine * mirror, -sine, cosine];
  // The furthest point to the left goes to 0, and so does the one at the top.
  const left = Math.min(0, a * width) + Math.min(0, c * height);
  const top = Math.min(0, b * width) + Math.min(0, d * height);
  return [a, b, c, d, -left, -top];
}

export const wholeBox = ({ width, height }) => ({ x: 0, y: 0, width, height });
export const isWhole = (box, size) => box.width === size.width && box.height === size.height;

// The sides closest to a width, with the proportions of `ratio` and no larger than `most`.
function proportional(width, ratio, most) {
  const fitting = Math.min(width, most.width, most.height * ratio);
  return {
    width: clamp(Math.round(fitting), 1, most.width),
    height: clamp(Math.round(fitting / ratio), 1, most.height),
  };
}

// Moves a box as far as the edges of the image let it.
export function moveBox(box, across, down, size) {
  return {
    ...box,
    x: clamp(Math.round(box.x + across), 0, size.width - box.width),
    y: clamp(Math.round(box.y + down), 0, size.height - box.height),
  };
}

// A box with other sides and, as far as it fits, the same center.
function resizeAround({ x, y, width, height }, sides, size) {
  return moveBox({ x, y, ...sides }, (width - sides.width) / 2, (height - sides.height) / 2, size);
}

// The largest box with some proportions, around the center of another one.
export const largestBox = (ratio, box, size) => resizeAround(box, proportional(Infinity, ratio, size), size);

// The box from a corner that stays still to a point. `across` and `down` say its direction: 1 or -1.
export function stretch(still, { across, down }, point, size, ratio) {
  const most = {
    width: across > 0 ? size.width - still.x : still.x,
    height: down > 0 ? size.height - still.y : still.y,
  };
  const width = clamp(Math.round((point.x - still.x) * across), 1, most.width);
  const height = clamp(Math.round((point.y - still.y) * down), 1, most.height);
  const sides = ratio ? proportional(Math.max(width, height * ratio), ratio, most) : { width, height };
  return {
    x: across > 0 ? still.x : still.x - sides.width,
    y: down > 0 ? still.y : still.y - sides.height,
    ...sides,
  };
}

// Takes one of the edges or corners of a box to a point. `across` and `down` say which one: -1, 0 or 1.
export function resizeBox(box, { across, down }, point, size, ratio) {
  const end = { x: box.x + box.width, y: box.y + box.height };
  const still = { x: across < 0 ? end.x : box.x, y: down < 0 ? end.y : box.y };
  const direction = { across: across || 1, down: down || 1 };
  if (across && down) return stretch(still, direction, point, size, ratio);

  // An edge moves on its own. With fixed proportions the other two sides follow it, both alike.
  const moved = stretch(still, direction, { x: across ? point.x : end.x, y: down ? point.y : end.y }, size);
  if (!ratio) return moved;
  const most = {
    width: across > 0 ? size.width - still.x : across ? still.x : size.width,
    height: down > 0 ? size.height - still.y : down ? still.y : size.height,
  };
  const sides = proportional(across ? moved.width : moved.height * ratio, ratio, most);
  const resized = resizeAround(box, sides, size);
  if (across) return { ...resized, x: across > 0 ? still.x : still.x - sides.width };
  return { ...resized, y: down > 0 ? still.y : still.y - sides.height };
}

// Gives a box an exact place. What does not fit there any more is cut.
export function placeBox(box, place, size, ratio) {
  const x = clamp(Math.round(place.x ?? box.x), 0, size.width - 1);
  const y = clamp(Math.round(place.y ?? box.y), 0, size.height - 1);
  const room = { width: size.width - x, height: size.height - y };
  const sides = ratio
    ? proportional(box.width, ratio, room)
    : { width: Math.min(box.width, room.width), height: Math.min(box.height, room.height) };
  return { x, y, ...sides };
}

// Gives a box an exact width or height. It moves if it does not fit where it is.
export function sizeBox(box, { width, height }, size, ratio) {
  const sides = ratio
    ? proportional(Math.max(1, width ?? height * ratio), ratio, size)
    : {
        width: clamp(Math.round(width ?? box.width), 1, size.width),
        height: clamp(Math.round(height ?? box.height), 1, size.height),
      };
  return moveBox({ ...box, ...sides }, 0, 0, size);
}
