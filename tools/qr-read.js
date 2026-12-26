import { fail } from "./fail.js";
import { openImage } from "./image.js";

export const WORKER = "./qr-read-worker.js";
let stop = () => {};

function decode(images) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(WORKER, import.meta.url), { type: "module" });
    stop = () => { worker.terminate(); reject(new Error("Replaced by a newer run")); };
    worker.onerror = () => { worker.terminate(); reject(new Error("The reader did not start")); };
    worker.onmessage = ({ data }) => { worker.terminate(); resolve(data); };
    worker.postMessage(images, images.map(({ data }) => data.buffer));
  });
}

const plain = (text) => text.replace(/\\([\\;,:"])/g, "$1");
const both = (en, es) => ({ en, es });

// The parts of what a code says, when it is something that phones understand.
export function explain(text, lang) {
  if (/^WIFI:/i.test(text)) {
    const fields = Object.fromEntries([...text.slice(5).matchAll(/([A-Z]+):((?:\\.|[^\\;])*);/gi)].map((m) => [m[1].toUpperCase(), plain(m[2])]));
    return [{ label: both("Network", "Red"), value: fields.S || "" }, ...(fields.P ? [{ label: both("Password", "Contraseña"), value: fields.P }] : []), { label: both("Security", "Seguridad"), value: !fields.T || /^nopass$/i.test(fields.T) ? both("No password", "Sin contraseña")[lang] : fields.T }];
  }
  if (/^https?:\/\//i.test(text)) {
    let url;
    try { url = new URL(text); } catch { return []; }
    // What someone would miss at a glance: the site where the link really goes.
    return [{ label: both("Site it goes to: check it before you open it", "Sitio al que lleva: compruébalo antes de abrirlo"), value: url.host }];
  }
  return [];
}

export default {
  name: { en: "Read a QR code", es: "Leer un código QR" },
  about: { en: "See what a QR code in a photo or a screenshot says, without opening its link", es: "Mira lo que dice un código QR de una foto o una captura, sin abrir su enlace" },
  category: "images",
  fields: [{ id: "file", type: "file", accept: "image/*", label: { en: "Photo or screenshot with the code (it stays on your device)", es: "Foto o captura con el código (no sale de tu dispositivo)" } }],
  async run({ file }, lang) {
    stop();
    if (!file) throw fail("Choose an image.", "Elige una imagen.");
    const image = await openImage(file), images = [], large = Math.max(image.width, image.height);
    // A small copy is quick and hides the noise of a photo. If that fails, the code may be a small part of a large image.
    for (const most of [800, 1600, 3200]) {
      const scale = image.vector && large < 400 ? 800 / large : Math.min(1, most / large), w = Math.max(1, Math.round(image.width * scale)), h = Math.max(1, Math.round(image.height * scale));
      if (images.some((other) => other.width === w && other.height === h)) break;
      const { data } = (await image.draw(w, h, "#fff")).getContext("2d").getImageData(0, 0, w, h);
      images.push({ width: w, height: h, data });
    }
    const text = await decode(images);
    if (text === null) throw fail("No QR code found. Crop the image around it, or take a sharper photo from the front.", "No se ha encontrado ningún código QR. Recorta la imagen a su alrededor o haz una foto más nítida y de frente.");
    return [{ label: both("What it says", "Lo que dice"), value: text }, ...explain(text, lang)];
  },
};
