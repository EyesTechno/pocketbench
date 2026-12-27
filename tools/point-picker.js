// An image with a mark to move, a piece of it enlarged and the color under the mark.
import { followKeys } from "./arrow-keys.js";
import { toHex, toHsl, toRgb } from "./css-color.js";
import { element } from "./element.js";

const ZOOM = 11;

const clamp = (value, max) => Math.min(max, Math.max(0, value));

// The three ways to write a color of a canvas, whose parts go from 0 to 255.
export function writeColor([red, green, blue, alpha]) {
  const rgb = [red / 255, green / 255, blue / 255];
  return [toHex, toRgb, toHsl].map((write) => write(rgb, Math.round(alpha / 2.55) / 100)).join("\n");
}

class PointPicker {
  #canvas;
  #change;
  #x = 0;
  #y = 0;
  #mark = element("i");
  #zoom = element("canvas", { width: ZOOM, height: ZOOM, ariaHidden: "true" });
  #swatch = element("span", { className: "swatch" });
  #output = element("output");

  constructor(canvas, change) {
    this.#canvas = canvas;
    this.#change = change;
  }

  draw(lang) {
    const stage = this.#createStage(lang);
    this.#moveTo(this.#canvas.width / 2, this.#canvas.height / 2);
    const zoom = element("div", { className: "zoom" }, this.#zoom);
    return element("div", { className: "picker" }, stage, element("div", {}, zoom, this.#swatch, this.#output));
  }

  // The image with its mark, which follows the pointer and the arrow keys.
  #createStage(lang) {
    const stage = element("div", { className: "stage", tabIndex: 0 }, this.#canvas, this.#mark);
    stage.setAttribute("role", "application");
    stage.ariaLabel = {
      en: "Image. Move the mark with the arrow keys, or faster with Shift.",
      es: "Imagen. Mueve la marca con las flechas, o más rápido con Mayúsculas.",
    }[lang];
    stage.onpointerdown = (event) => {
      if (event.button) return;
      stage.setPointerCapture(event.pointerId);
      this.#follow(event);
    };
    stage.onpointermove = (event) => {
      if (stage.hasPointerCapture(event.pointerId)) this.#follow(event);
    };
    const sizeOf = () => this.#canvas;
    followKeys(stage, sizeOf, (across, down) => this.#moveTo(this.#x + across, this.#y + down));
    return stage;
  }

  #follow({ clientX, clientY }) {
    const { width, height } = this.#canvas;
    const box = this.#canvas.getBoundingClientRect();
    this.#moveTo(((clientX - box.left) / box.width) * width, ((clientY - box.top) / box.height) * height);
  }

  #moveTo(x, y) {
    const { width, height } = this.#canvas;
    this.#x = clamp(Math.floor(x), width - 1);
    this.#y = clamp(Math.floor(y), height - 1);
    this.#mark.style.left = `${((this.#x + 0.5) / width) * 100}%`;
    this.#mark.style.top = `${((this.#y + 0.5) / height) * 100}%`;
    this.#drawZoom();
    this.#showColor();
  }

  #drawZoom() {
    const enlarged = this.#zoom.getContext("2d");
    const half = (ZOOM - 1) / 2;
    enlarged.imageSmoothingEnabled = false;
    enlarged.clearRect(0, 0, ZOOM, ZOOM);
    enlarged.drawImage(this.#canvas, this.#x - half, this.#y - half, ZOOM, ZOOM, 0, 0, ZOOM, ZOOM);
  }

  #showColor() {
    const context = this.#canvas.getContext("2d", { willReadFrequently: true });
    const color = writeColor(context.getImageData(this.#x, this.#y, 1, 1).data);
    const [hex] = color.split("\n");
    this.#swatch.style.setProperty("--color", hex);
    this.#output.textContent = `${hex} (${this.#x}, ${this.#y})`;
    this.#change(color);
  }
}

// `change` gets the color under the mark each time that it moves.
export const drawPicker = (canvas, lang, change) => new PointPicker(canvas, change).draw(lang);
