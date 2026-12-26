// The image of a crop, as it is seen after turning it, with the part to keep marked on it.
import { matrixOf, sizeIn } from "./crop-box.js";
import { element } from "./element.js";
import { createCanvas } from "./image.js";

const TALLEST = 420; // Pixels of the screen for the image.
const SMALL = 100; // An icon would be too small to point at its pixels, so it is shown larger.

const TEXTS = {
  image: { en: "Image", es: "Imagen" },
  move: {
    en: "Part to keep. Move it with the arrow keys, or faster with Shift.",
    es: "Parte que se guarda. Muévela con las flechas, o más rápido con Mayúsculas.",
  },
  resize: {
    en: "Size of the part. Change it with the arrow keys, or faster with Shift.",
    es: "Tamaño de la parte. Cámbialo con las flechas, o más rápido con Mayúsculas.",
  },
};

// A canvas with only the part to keep, with all its pixels.
export async function drawCrop(image, { view, box }, type) {
  const { canvas, context } = createCanvas(box.width, box.height);
  if (type === "image/jpeg") {
    // It has no transparency.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, box.width, box.height);
  }
  context.translate(-box.x, -box.y);
  context.transform(...matrixOf(view, image));
  await image.paint(context, image.width, image.height);
  return canvas;
}

const percent = (part, whole) => `${(part / whole) * 100}%`;

// `picture` is a canvas with the image, which can be smaller than the real one. The parts of the result: the whole
// `element`, the `frame` and its `corner`, which take the focus, and two functions that draw what changes.
export function createStage(picture, lang) {
  const canvas = element("canvas");
  const frame = element("button", { type: "button", className: "frame", ariaLabel: TEXTS.move[lang] });
  const corner = element("button", { type: "button", className: "corner", ariaLabel: TEXTS.resize[lang] });
  const stage = element("div", { className: "stage", ariaLabel: TEXTS.image[lang] }, canvas, frame, corner);
  // In a group, a screen reader would keep the arrow keys for itself.
  stage.setAttribute("role", "application");

  function drawImage(view) {
    const { width, height } = sizeIn(view, picture);
    Object.assign(canvas, { width, height });
    const longest = Math.max(width, height);
    const isSmall = longest < SMALL;
    const scale = isSmall ? Math.floor(TALLEST / longest) : Math.min(1, TALLEST / height);
    stage.style.width = `${width * scale}px`;
    canvas.style.imageRendering = isSmall ? "pixelated" : "";
    const context = canvas.getContext("2d");
    context.setTransform(...matrixOf(view, picture));
    context.drawImage(picture, 0, 0);
  }

  function drawFrame(box, size) {
    frame.style.left = percent(box.x, size.width);
    frame.style.top = percent(box.y, size.height);
    frame.style.width = percent(box.width, size.width);
    frame.style.height = percent(box.height, size.height);
    corner.style.left = percent(box.x + box.width, size.width);
    corner.style.top = percent(box.y + box.height, size.height);
  }

  return { element: stage, frame, corner, drawImage, drawFrame };
}
