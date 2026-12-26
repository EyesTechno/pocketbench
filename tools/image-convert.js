import { fail } from "./fail.js";
import { extension } from "./file-type.js";
import { bytesOf, openImage, toFile } from "./image.js";
import { picture } from "./picture.js";
import { zip } from "./zip.js";

export const WORKER = "./png-small-worker.js";
const MOST = 50;
let turn = 0, stop = () => {};

// Choosing the colors of a large image takes a while, and the page must not wait.
function small(canvas) {
  const { width, height } = canvas, { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(WORKER, import.meta.url), { type: "module" }), broken = () => { worker.terminate(); reject(fail("This image could not be made smaller. Try another format.", "No se ha podido reducir esta imagen. Prueba con otro formato.")); };
    stop = () => { worker.terminate(); reject(new Error("Replaced by a newer run")); };
    worker.onerror = broken;
    worker.onmessage = ({ data: { blob } }) => { if (!blob) return broken(); worker.terminate(); resolve(blob); };
    worker.postMessage({ pixels: data, width, height }, [data.buffer]);
  });
}

// Fits in the box without changing the proportions. Only a drawing can grow: a photo would just get blurred.
export function fit(width, height, most, tallest, vector) {
  const scale = Math.min(most ? most / width : Infinity, tallest ? tallest / height : Infinity, vector && (most || tallest) ? Infinity : 1);
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

async function convert(file, { format, quality, width, height }, lang) {
  const image = await openImage(file), [w, h] = fit(image.width, image.height, Number(width), Number(height), image.vector);
  const same = { "image/jpeg": "jpeg", "image/webp": "webp", "image/heic": "jpeg", "image/avif": "jpeg" }[image.type] || "png", to = format === "same" ? same : format;
  const type = `image/${to === "png8" ? "png" : to}`, canvas = await image.draw(w, h, to === "jpeg" ? "#fff" : undefined);
  const blob = to === "png8" ? await small(canvas) : await toFile(canvas, type, to === "png" ? undefined : Number(quality) / 100);
  const change = Math.round((1 - blob.size / file.size) * 100), text = (en, es) => ({ en, es })[lang];
  const notes = [
    w === image.width && h === image.height ? `${w} × ${h} px` : `${image.width} × ${image.height} → ${w} × ${h} px`,
    `${bytesOf(file.size, lang)} → ${bytesOf(blob.size, lang)} (${change > 0 ? text(`${change}% smaller`, `${change} % menos`) : change < 0 ? text(`${-change}% larger`, `${-change} % más`) : text("the same size", "igual")})`,
    ...(change <= 0 && to === "png" && image.type === "image/png" ? [text("The original was already well compressed. PNG with 256 colors or WebP take less.", "El original ya estaba bien comprimido. PNG con 256 colores o WebP ocupan menos.")] : []),
    ...(image.type === "image/gif" ? [text("If it moves, only the first picture is kept.", "Si se mueve, solo se guarda la primera imagen.")] : []),
  ];
  return { name: `${file.name.replace(/\.[^.]*$/, "") || "image"}.${extension(type)}`, blob, notes, before: file.size };
}

const lossy = ({ format }) => format !== "png" && format !== "png8";

export default {
  name: { en: "Convert, resize and compress images", es: "Convertir, redimensionar y comprimir imágenes" },
  about: { en: "PNG, JPEG, WebP and SVG, one or many at once, without the location or other hidden data", es: "PNG, JPEG, WebP y SVG, una o muchas a la vez, sin la ubicación ni otros datos ocultos" },
  category: "images",
  fields: [
    { id: "files", type: "file", multiple: true, accept: "image/*", label: { en: "Images (they stay on your device)", es: "Imágenes (no salen de tu dispositivo)" } },
    { id: "format", type: "select", label: { en: "Convert to", es: "Convertir a" }, options: { same: { en: "The same format", es: "El mismo formato" }, jpeg: { en: "JPEG", es: "JPEG" }, webp: { en: "WebP: usually the smallest", es: "WebP: normalmente el que menos ocupa" }, png: { en: "PNG", es: "PNG" }, png8: { en: "PNG with 256 colors: much smaller", es: "PNG con 256 colores: ocupa mucho menos" } } },
    { id: "quality", type: "number", label: { en: "Quality of JPEG and WebP, from 1 to 100", es: "Calidad de JPEG y WebP, de 1 a 100" }, value: "80", min: 1, max: 100, when: lossy },
    { id: "width", type: "number", label: { en: "Largest width, in pixels (optional)", es: "Ancho máximo, en píxeles (opcional)" }, min: 1, max: 16000 },
    { id: "height", type: "number", label: { en: "Largest height, in pixels (optional)", es: "Alto máximo, en píxeles (opcional)" }, min: 1, max: 16000 },
  ],
  async run({ files, ...options }, lang) {
    const mine = ++turn;
    stop();
    if (!files?.length) throw fail("Choose an image.", "Elige una imagen.");
    if (files.length > MOST) throw fail(`Choose up to ${MOST} images at once.`, `Elige hasta ${MOST} imágenes a la vez.`);
    if (lossy(options) && !(options.quality >= 1 && options.quality <= 100)) throw fail("The quality goes from 1 to 100.", "La calidad va de 1 a 100.");
    for (const side of [options.width, options.height]) if (side !== "" && !(Number.isInteger(Number(side)) && side >= 1 && side <= 16000)) throw fail("The width and the height go from 1 to 16000 pixels.", "El ancho y el alto van de 1 a 16000 píxeles.");
    const done = [], errors = [];
    for (const file of files) {
      try { done.push(await convert(file, options, lang)); } catch (error) { if (mine !== turn || !error.text || files.length === 1) throw error; errors.push(error.text[lang]); }
      // Another image or another option was chosen in the meantime.
      if (mine !== turn) throw new Error("Replaced by a newer run");
    }
    if (!done.length) throw fail(...["en", "es"].map(() => errors.join(" ")));
    const parts = done.map(({ name, blob, notes }) => ({ label: { en: name, es: name }, value: notes.join("\n"), blob, file: name, preview: () => picture(blob, name) }));
    if (done.length > 1) {
      const all = zip(await Promise.all(done.map(async ({ name, blob }) => ({ name, bytes: new Uint8Array(await blob.arrayBuffer()) })))), sum = (key) => done.reduce((n, one) => n + key(one), 0);
      parts.unshift({ label: { en: "All the images, in a ZIP", es: "Todas las imágenes, en un ZIP" }, value: [`${done.length}: ${bytesOf(sum((d) => d.before), lang)} → ${bytesOf(sum((d) => d.blob.size), lang)}`, ...errors].join("\n"), blob: all, file: "images.zip" });
    }
    return parts;
  },
};
