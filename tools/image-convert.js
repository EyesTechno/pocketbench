import { readBytes } from "./bytes.js";
import { fail } from "./fail.js";
import { extension } from "./file-type.js";
import { openImage, toFile, writeSize } from "./image.js";
import { picture } from "./picture.js";
import { zip } from "./zip.js";

export const WORKER = "./png-small-worker.js";
const MOST = 50;
const MOST_PIXELS = 16000;
let turn = 0;
let stop = () => {};

// Choosing the colors of a large image takes a while, and the page must not wait.
function reduceColors(canvas) {
  const { width, height } = canvas;
  const { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(WORKER, import.meta.url), { type: "module" });
    const giveUp = () => {
      worker.terminate();
      reject(
        fail(
          "This image could not be made smaller. Try another format.",
          "No se ha podido reducir esta imagen. Prueba con otro formato.",
        ),
      );
    };
    stop = () => {
      worker.terminate();
      reject(new Error("Replaced by a newer run"));
    };
    worker.onerror = giveUp;
    worker.onmessage = ({ data: { blob } }) => {
      if (!blob) return giveUp();
      worker.terminate();
      resolve(blob);
    };
    worker.postMessage({ pixels: data, width, height }, [data.buffer]);
  });
}

// Fits in the box without changing the proportions. Only a drawing can grow: a photo would just get blurred.
export function fit(width, height, most, tallest, vector) {
  const scales = [most ? most / width : Infinity, tallest ? tallest / height : Infinity];
  const canGrow = vector && (most || tallest);
  const scale = Math.min(...scales, canGrow ? Infinity : 1);
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

// The format that each kind of image keeps. The others become PNG, and photos that few browsers can write become JPEG.
const SAME = { "image/jpeg": "jpeg", "image/webp": "webp", "image/heic": "jpeg", "image/avif": "jpeg" };

function describeSize(before, after) {
  const from = `${before.width} × ${before.height}`;
  const to = `${after.width} × ${after.height}`;
  return from === to ? `${to} px` : `${from} → ${to} px`;
}

// How much smaller the new file is, in percent. It is negative if it is larger.
function describeSaving(percent) {
  if (percent > 0) return { en: `${percent}% smaller`, es: `${percent} % menos` };
  if (percent < 0) return { en: `${-percent}% larger`, es: `${-percent} % más` };
  return { en: "the same size", es: "igual" };
}

const WELL_COMPRESSED = {
  en: "The original was already well compressed. PNG with 256 colors or WebP take less.",
  es: "El original ya estaba bien comprimido. PNG con 256 colores o WebP ocupan menos.",
};

const ONE_PICTURE = {
  en: "If it moves, only the first picture is kept.",
  es: "Si se mueve, solo se guarda la primera imagen.",
};

async function convert(file, { format, quality, width, height }, lang) {
  const image = await openImage(file);
  const size = fit(image.width, image.height, Number(width), Number(height), image.vector);
  const to = format === "same" ? SAME[image.type] || "png" : format;
  const type = to === "png8" ? "image/png" : `image/${to}`;
  // JPEG has no transparency.
  const canvas = await image.draw(...size, to === "jpeg" ? "#fff" : undefined);
  const share = to === "png" ? undefined : Number(quality) / 100;
  const blob = to === "png8" ? await reduceColors(canvas) : await toFile(canvas, type, share);

  const saved = Math.round((1 - blob.size / file.size) * 100);
  const notes = [
    describeSize(image, { width: size[0], height: size[1] }),
    `${writeSize(file.size, lang)} → ${writeSize(blob.size, lang)} (${describeSaving(saved)[lang]})`,
  ];
  if (saved <= 0 && to === "png" && image.type === "image/png") notes.push(WELL_COMPRESSED[lang]);
  if (image.type === "image/gif") notes.push(ONE_PICTURE[lang]);
  const name = file.name.replace(/\.[^.]*$/, "") || "image";
  return { name: `${name}.${extension(type)}`, blob, notes, before: file.size };
}

// All the images in one file, and how much they took before and after.
async function pack(done, errors, lang) {
  const files = done.map(async ({ name, blob }) => ({ name, bytes: await readBytes(blob) }));
  const before = done.reduce((sum, one) => sum + one.before, 0);
  const after = done.reduce((sum, one) => sum + one.blob.size, 0);
  const total = `${done.length}: ${writeSize(before, lang)} → ${writeSize(after, lang)}`;
  return {
    label: { en: "All the images, in a ZIP", es: "Todas las imágenes, en un ZIP" },
    value: [total, ...errors].join("\n"),
    blob: zip(await Promise.all(files)),
    file: "images.zip",
  };
}

const lossy = ({ format }) => format !== "png" && format !== "png8";

export default {
  name: {
    en: "Convert, resize and compress images",
    es: "Convertir, redimensionar y comprimir imágenes",
  },
  about: {
    en: "PNG, JPEG, WebP and SVG, one or many at once, without the location or other hidden data",
    es: "PNG, JPEG, WebP y SVG, una o muchas a la vez, sin la ubicación ni otros datos ocultos",
  },
  category: "images",
  fields: [
    {
      id: "files",
      type: "file",
      multiple: true,
      accept: "image/*",
      label: {
        en: "Images (they stay on your device)",
        es: "Imágenes (no salen de tu dispositivo)",
      },
    },
    {
      id: "format",
      type: "select",
      label: { en: "Convert to", es: "Convertir a" },
      options: {
        same: { en: "The same format", es: "El mismo formato" },
        jpeg: { en: "JPEG", es: "JPEG" },
        webp: { en: "WebP: usually the smallest", es: "WebP: normalmente el que menos ocupa" },
        png: { en: "PNG", es: "PNG" },
        png8: {
          en: "PNG with 256 colors: much smaller",
          es: "PNG con 256 colores: ocupa mucho menos",
        },
      },
    },
    {
      id: "quality",
      type: "number",
      label: {
        en: "Quality of JPEG and WebP, from 1 to 100",
        es: "Calidad de JPEG y WebP, de 1 a 100",
      },
      value: "80",
      min: 1,
      max: 100,
      when: lossy,
    },
    {
      id: "width",
      type: "number",
      label: {
        en: "Largest width, in pixels (optional)",
        es: "Ancho máximo, en píxeles (opcional)",
      },
      min: 1,
      max: MOST_PIXELS,
    },
    {
      id: "height",
      type: "number",
      label: {
        en: "Largest height, in pixels (optional)",
        es: "Alto máximo, en píxeles (opcional)",
      },
      min: 1,
      max: MOST_PIXELS,
    },
  ],

  async run({ files, ...options }, lang) {
    const mine = ++turn;
    stop();
    if (!files?.length) throw fail("Choose an image.", "Elige una imagen.");
    if (files.length > MOST) {
      throw fail(`Choose up to ${MOST} images at once.`, `Elige hasta ${MOST} imágenes a la vez.`);
    }
    if (lossy(options) && !(options.quality >= 1 && options.quality <= 100)) {
      throw fail("The quality goes from 1 to 100.", "La calidad va de 1 a 100.");
    }
    for (const side of [options.width, options.height]) {
      if (side !== "" && !(Number.isInteger(Number(side)) && side >= 1 && side <= MOST_PIXELS)) {
        throw fail(
          "The width and the height go from 1 to 16000 pixels.",
          "El ancho y el alto van de 1 a 16000 píxeles.",
        );
      }
    }
    const done = [];
    const errors = [];
    for (const file of files) {
      try {
        done.push(await convert(file, options, lang));
      } catch (error) {
        if (mine !== turn || !error.text || files.length === 1) throw error;
        errors.push(error.text[lang]);
      }
      // Another image or another option was chosen in the meantime.
      if (mine !== turn) throw new Error("Replaced by a newer run");
    }
    if (!done.length) {
      const message = errors.join(" ");
      throw fail(message, message);
    }
    const parts = done.map(({ name, blob, notes }) => ({
      label: { en: name, es: name },
      value: notes.join("\n"),
      blob,
      file: name,
      preview: () => picture(blob, name),
    }));
    return done.length > 1 ? [await pack(done, errors, lang), ...parts] : parts;
  },
};
