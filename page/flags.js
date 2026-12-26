// The flags are emoji. Windows has none, and most of its browsers show two letters in their place, so there the ISO
// code goes in a small label. Nothing is downloaded.
import { el } from "./dom.js";

const SIDE = 24; // Pixels of the test drawing.
const FIRST_LETTER = 0x1f1e6; // The regional indicator A.

const flagOf = (country) =>
  String.fromCodePoint(...Array.from(country, (letter) => FIRST_LETTER + letter.charCodeAt(0) - "A".charCodeAt(0)));

function draw(text, color) {
  const canvas = el("canvas", { width: SIDE, height: SIDE });
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.font = `${SIDE / 2}px sans-serif`;
  context.fillStyle = color;
  context.fillText(text, 0, SIDE / 2);
  return context.getImageData(0, 0, SIDE, SIDE).data;
}

// A picture keeps its colors, and letters take the one that they are drawn with.
function canDraw() {
  const black = draw(flagOf("ES"), "#000");
  const white = draw(flagOf("ES"), "#fff");
  return black.some(Boolean) && black.every((value, place) => value === white[place]);
}

let hasFlags;

export function createFlag(country) {
  hasFlags ??= canDraw();
  const props = hasFlags ? { textContent: flagOf(country) } : { textContent: country, className: "letters" };
  return el("i", { ariaHidden: "true", ...props });
}
