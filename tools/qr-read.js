import { fail } from "./fail.js";
import { openImage } from "./image.js";

export const WORKER = "./qr-read-worker.js";
let stop = () => {};

function decode(images) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(WORKER, import.meta.url), { type: "module" });
    stop = () => {
      worker.terminate();
      reject(new Error("Replaced by a newer run"));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new Error("The reader did not start"));
    };
    worker.onmessage = ({ data }) => {
      worker.terminate();
      resolve(data);
    };
    worker.postMessage(
      images,
      images.map(({ data }) => data.buffer),
    );
  });
}

const removeEscapes = (text) => text.replace(/\\([\\;,:"])/g, "$1");

// The parts of WIFI:T:WPA;S:name;P:password;;
function explainWifi(text, lang) {
  const parts = [...text.slice("WIFI:".length).matchAll(/([A-Z]+):((?:\\.|[^\\;])*);/gi)];
  const fields = Object.fromEntries(parts.map(([, name, value]) => [name.toUpperCase(), removeEscapes(value)]));
  const { S: network = "", P: password, T: security } = fields;
  const isOpen = !security || /^nopass$/i.test(security);
  const results = [
    { label: { en: "Network", es: "Red" }, value: network },
    {
      label: { en: "Security", es: "Seguridad" },
      value: isOpen ? { en: "No password", es: "Sin contraseña" }[lang] : security,
    },
  ];
  if (password) results.splice(1, 0, { label: { en: "Password", es: "Contraseña" }, value: password });
  return results;
}

// What someone would miss at a glance: the site where the link really goes.
function explainLink(text) {
  try {
    const { host } = new URL(text);
    const label = {
      en: "Site it goes to: check it before you open it",
      es: "Sitio al que lleva: compruébalo antes de abrirlo",
    };
    return [{ label, value: host }];
  } catch {
    return [];
  }
}

// The parts of what a code says, when it is something that phones understand.
export function explain(text, lang) {
  if (/^WIFI:/i.test(text)) return explainWifi(text, lang);
  return /^https?:\/\//i.test(text) ? explainLink(text) : [];
}

const SIDES = [800, 1600, 3200];
const SMALL_DRAWING = 400;

// The image in several sizes. A small copy is quick and hides the noise of a photo. If that fails, the code may be a
// small part of a large image.
async function drawCopies(image) {
  const copies = [];
  const largest = Math.max(image.width, image.height);
  for (const side of SIDES) {
    const canGrow = image.vector && largest < SMALL_DRAWING;
    const scale = canGrow ? SIDES[0] / largest : Math.min(1, side / largest);
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    if (copies.some((other) => other.width === width && other.height === height)) break;
    const canvas = await image.draw(width, height, "#fff");
    const { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
    copies.push({ width, height, data });
  }
  return copies;
}

export default {
  name: { en: "Read a QR code", es: "Leer un código QR" },
  about: {
    en: "See what a QR code in a photo or a screenshot says, without opening its link",
    es: "Mira lo que dice un código QR de una foto o una captura, sin abrir su enlace",
  },
  category: "images",
  fields: [
    {
      id: "file",
      type: "file",
      accept: "image/*",
      label: {
        en: "Photo or screenshot with the code (it stays on your device)",
        es: "Foto o captura con el código (no sale de tu dispositivo)",
      },
    },
  ],

  async run({ file }, lang) {
    stop();
    if (!file) throw fail("Choose an image.", "Elige una imagen.");
    const text = await decode(await drawCopies(await openImage(file)));
    if (text === null) {
      throw fail(
        "No QR code found. Crop the image around it, or take a sharper photo from the front.",
        "No se ha encontrado ningún código QR. Recorta la imagen a su alrededor o haz una foto más nítida y de frente.",
      );
    }
    return [{ label: { en: "What it says", es: "Lo que dice" }, value: text }, ...explain(text, lang)];
  },
};
