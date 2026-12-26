import test from "node:test";
import assert from "node:assert/strict";
import {
  CHANGES,
  FIRST_VIEW,
  largestBox,
  matrixOf,
  moveBox,
  placeBox,
  resizeBox,
  sizeBox,
  sizeIn,
  stretch,
  wholeBox,
} from "../tools/crop-box.js";
import { repeatableRandom } from "./helpers.js";

const size = { width: 400, height: 300 };
const box = { x: 100, y: 50, width: 200, height: 100 };
const boxOf = (x, y, width, height) => ({ x, y, width, height });

// The point of the canvas where a point of the image goes.
function place([a, b, c, d, e, f], [x, y]) {
  return [a * x + c * y + e, b * x + d * y + f];
}
const pointsSeen = (view) =>
  [
    [0, 0],
    [400, 0],
    [0, 300],
  ].map((point) => place(matrixOf(view, size), point));

test("turns and flips the image as it is seen at each moment", () => {
  const { turnLeft, turnRight, flipAcross, flipDown } = CHANGES;
  // Where the top left, top right and bottom left corners go.
  assert.deepEqual(pointsSeen(FIRST_VIEW), [
    [0, 0],
    [400, 0],
    [0, 300],
  ]);
  assert.deepEqual(pointsSeen(turnRight.view(FIRST_VIEW)), [
    [300, 0],
    [300, 400],
    [0, 0],
  ]);
  assert.deepEqual(pointsSeen(turnLeft.view(FIRST_VIEW)), [
    [0, 400],
    [0, 0],
    [300, 400],
  ]);
  assert.deepEqual(pointsSeen(flipAcross.view(FIRST_VIEW)), [
    [400, 0],
    [0, 0],
    [400, 300],
  ]);
  assert.deepEqual(pointsSeen(flipDown.view(FIRST_VIEW)), [
    [0, 300],
    [400, 300],
    [0, 0],
  ]);
  // Left and right of what is on screen, although the image is on its side.
  assert.deepEqual(pointsSeen(flipAcross.view(turnRight.view(FIRST_VIEW))), [
    [0, 0],
    [0, 400],
    [300, 0],
  ]);
});

test("keeps the same part of the image after any turns and flips", () => {
  const random = repeatableRandom(7);
  const names = Object.keys(CHANGES);
  for (let round = 0; round < 200; round++) {
    let view = FIRST_VIEW;
    let part = box;
    for (let step = 0; step <= random(6); step++) {
      const change = CHANGES[names[random(names.length)]];
      part = change.box(part, sizeIn(view, size));
      view = change.view(view);
    }
    const ends = [
      [box.x, box.y],
      [box.x + box.width, box.y + box.height],
    ];
    const [[x1, y1], [x2, y2]] = ends.map((point) => place(matrixOf(view, size), point));
    const expected = boxOf(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x1 - x2), Math.abs(y1 - y2));
    assert.deepEqual(part, expected, JSON.stringify(view));
  }
});

test("moves the part without leaving the image", () => {
  assert.deepEqual(moveBox(box, 10.4, -20, size), boxOf(110, 30, 200, 100));
  assert.deepEqual(moveBox(box, 999, 999, size), boxOf(200, 200, 200, 100));
  assert.deepEqual(moveBox(box, -999, -999, size), boxOf(0, 0, 200, 100));
});

test("fits the largest part with some proportions around the same center", () => {
  assert.deepEqual(largestBox(1, wholeBox(size), size), boxOf(50, 0, 300, 300));
  assert.deepEqual(largestBox(16 / 9, wholeBox(size), size), boxOf(0, 38, 400, 225));
  assert.deepEqual(largestBox(1, boxOf(0, 0, 100, 100), size), boxOf(0, 0, 300, 300));
});

test("changes an edge or a corner and leaves the opposite one still", () => {
  const drag = (across, down, x, y, ratio) => resizeBox(box, { across, down }, { x, y }, size, ratio);
  assert.deepEqual(drag(1, 1, 350, 200), boxOf(100, 50, 250, 150));
  assert.deepEqual(drag(-1, -1, 20, 10), boxOf(20, 10, 280, 140));
  assert.deepEqual(drag(1, 0, 350, 999), boxOf(100, 50, 250, 100));
  assert.deepEqual(drag(0, -1, 999, 0), boxOf(100, 0, 200, 150));
  // Beyond the opposite edge there is always one pixel left.
  assert.deepEqual(drag(1, 1, 0, 0), boxOf(100, 50, 1, 1));
  // With fixed proportions, the corner follows the pointer until an edge of the image stops it.
  assert.deepEqual(drag(1, 1, 200, 60, 2), boxOf(100, 50, 100, 50));
  assert.deepEqual(drag(1, 1, 400, 300, 2), boxOf(100, 50, 300, 150));
  assert.deepEqual(drag(1, 0, 340, 0, 2), boxOf(100, 40, 240, 120));
  assert.deepEqual(drag(0, 1, 0, 190, 2), boxOf(60, 50, 280, 140));
});

test("marks a new part in any direction", () => {
  const still = { x: 200, y: 150 };
  assert.deepEqual(stretch(still, { across: 1, down: 1 }, { x: 250, y: 170 }, size), boxOf(200, 150, 50, 20));
  assert.deepEqual(stretch(still, { across: -1, down: -1 }, { x: 150, y: 140 }, size), boxOf(150, 140, 50, 10));
  assert.deepEqual(stretch(still, { across: -1, down: 1 }, { x: 0, y: 300 }, size, 1), boxOf(50, 150, 150, 150));
});

test("takes exact numbers", () => {
  // A new place leaves less room, and a new size moves the part if it has to.
  assert.deepEqual(placeBox(box, { x: 300 }, size), boxOf(300, 50, 100, 100));
  assert.deepEqual(placeBox(box, { y: 9999 }, size), boxOf(100, 299, 200, 1));
  assert.deepEqual(sizeBox(box, { width: 350 }, size), boxOf(50, 50, 350, 100));
  assert.deepEqual(sizeBox(box, { height: -5 }, size), boxOf(100, 50, 200, 1));
  assert.deepEqual(placeBox(box, { x: 300 }, size, 2), boxOf(300, 50, 100, 50));
  assert.deepEqual(sizeBox(box, { height: 150 }, size, 2), boxOf(100, 50, 300, 150));
  assert.deepEqual(sizeBox(box, { width: 9999 }, size, 1), boxOf(100, 0, 300, 300));
});

test("never leaves the image or loses the proportions, whatever someone does", () => {
  const random = repeatableRandom(11);
  const ratios = [undefined, 1, 4 / 3, 9 / 16];
  for (let round = 0; round < 500; round++) {
    const ratio = ratios[random(ratios.length)];
    const edges = [-1, 0, 1];
    let part = ratio ? largestBox(ratio, wholeBox(size), size) : wholeBox(size);
    for (let step = 0; step < 6; step++) {
      const edge = { across: edges[random(3)], down: edges[random(3)] };
      const point = { x: random(401), y: random(301) };
      part = edge.across || edge.down ? resizeBox(part, edge, point, size, ratio) : placeBox(part, point, size, ratio);
      const { x, y, width, height } = part;
      const message = JSON.stringify({ part, edge, point, ratio });
      assert.ok([x, y, width, height].every(Number.isInteger), message);
      assert.ok(x >= 0 && y >= 0 && width > 0 && height > 0, message);
      assert.ok(x + width <= size.width && y + height <= size.height, message);
      if (ratio) assert.ok(Math.abs(width - height * ratio) <= Math.max(1, ratio), message);
    }
  }
});
