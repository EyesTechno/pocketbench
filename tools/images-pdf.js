import { utf8 } from "./bytes.js";
import { readExif } from "./exif.js";
import { fail } from "./fail.js";
import { sniff } from "./file-type.js";
import { bytesOf, openImage } from "./image.js";
import { cleaners } from "./photo-clean.js";

const MOST = 100;
const PAPER = { a4: [595.28, 841.89], letter: [612, 792] };

// Size, components and turn of a JPEG, to put it in the PDF as it is. Nothing if the PDF could show it with other colors.
export function readJpeg(bytes) {
  let turn = 1;
  for (let at = 2; at + 9 < bytes.length && bytes[at] === 0xff;) {
    const mark = bytes[at + 1], size = (bytes[at + 2] << 8) | bytes[at + 3];
    if (mark === 0xff) { at++; continue; }
    if (mark === 0xe1 && bytes[at + 4] === 69) turn = readExif(bytes.subarray(at + 10, at + 2 + size)).turn || turn;
    if (mark >= 0xc0 && mark <= 0xc2) return bytes[at + 4] === 8 && [1, 3].includes(bytes[at + 9]) ? { height: (bytes[at + 5] << 8) | bytes[at + 6], width: (bytes[at + 7] << 8) | bytes[at + 8], gray: bytes[at + 9] === 1, turn } : null;
    if (mark === 0xda) return null;
    at += 2 + size;
  }
  return null;
}

// How each camera turn places the image in a page of 1 × 1.
const TURNS = [, [1, 0, 0, 1, 0, 0], [-1, 0, 0, 1, 1, 0], [-1, 0, 0, -1, 1, 1], [1, 0, 0, -1, 0, 1], [0, -1, -1, 0, 1, 1], [0, -1, 1, 0, 0, 1], [0, 1, 1, 0, 0, 0], [0, 1, -1, 0, 1, 0]];
const n = (value) => String(Number(value.toFixed(3)));

// `images` has { width, height, turn, gray, filter, bytes }. `paper` is a size in points, or nothing for pages as large as each image.
export function pdf(images, { paper, margin = 0 }) {
  const parts = [], places = [];
  let size = 0;
  const add = (...pieces) => { for (const piece of pieces) { const bytes = typeof piece === "string" ? utf8(piece) : piece; parts.push(bytes); size += bytes.length; } };
  const object = (id, ...pieces) => { places[id] = size; add(`${id} 0 obj\n`, ...pieces, "\nendobj\n"); };
  add("%PDF-1.4\n%", Uint8Array.of(226, 227, 207, 211), "\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] >>`);
  images.forEach((image, i) => {
    const id = 3 + i * 3, turned = image.turn > 4, wide = turned ? image.height : image.width, tall = turned ? image.width : image.height;
    // Pages as large as the image use 96 points per inch, like a browser, up to the 200 inches that readers take.
    const shrink = Math.min(0.75, 14400 / Math.max(wide, tall));
    const [w, h] = !paper ? [wide * shrink + 2 * margin, tall * shrink + 2 * margin] : wide > tall ? [paper[1], paper[0]] : paper;
    const scale = Math.min((w - 2 * margin) / wide, (h - 2 * margin) / tall), iw = wide * scale, ih = tall * scale;
    const [a, b, c, d, e, f] = TURNS[image.turn] || TURNS[1], x = (w - iw) / 2, y = (h - ih) / 2;
    const draw = `q ${[a * iw, b * ih, c * iw, d * ih, e * iw + x, f * ih + y].map(n).join(" ")} cm /I Do Q`;
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(w)} ${n(h)}] /Resources << /XObject << /I ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`);
    object(id + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    object(id + 2, `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /Device${image.gray ? "Gray" : "RGB"} /BitsPerComponent 8 /Filter /${image.filter} ${image.filter === "FlateDecode" ? `/DecodeParms << /Predictor 15 /Colors 3 /Columns ${image.width} >> ` : ""}/Length ${image.bytes.length} >>\nstream\n`, image.bytes, "\nendstream");
  });
  const start = size;
  add(`xref\n0 ${places.length}\n0000000000 65535 f \n${places.slice(1).map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${places.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

async function prepare(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (sniff(bytes) === "image/jpeg") {
    const known = readJpeg(bytes);
    // The photo goes in without its location or other hidden data.
    if (known) try { return { ...known, filter: "DCTDecode", bytes: new Uint8Array(await new Blob(cleaners["image/jpeg"](bytes).parts).arrayBuffer()) }; } catch { /* The browser may still open it. */ }
  }
  const image = await openImage(file), { width, height } = image, { data } = (await image.draw(width, height, "#fff")).getContext("2d").getImageData(0, 0, width, height), line = width * 3 + 1, rows = new Uint8Array(line * height);
  // Each row holds how it changes from the one above (2), which takes less.
  for (let y = 0, i = 0; y < height; y++) {
    rows[y * line] = 2;
    for (let x = 0, at = y * line + 1; x < width; x++, i += 4) for (let k = 0; k < 3; k++) rows[at++] = data[i + k] - (y ? data[i + k - width * 4] : 0);
  }
  return { width, height, turn: 1, filter: "FlateDecode", bytes: new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()) };
}

let turn = 0;
export default {
  name: { en: "Images to PDF", es: "Imágenes a PDF" },
  about: { en: "Put photos, scans or screenshots in one PDF, a page for each, without losing quality", es: "Junta fotos, escaneos o capturas en un PDF, una por página, sin perder calidad" },
  category: "images",
  fields: [
    { id: "files", type: "file", multiple: true, accept: "image/*", label: { en: "Images (they stay on your device)", es: "Imágenes (no salen de tu dispositivo)" } },
    { id: "order", type: "select", label: { en: "Order of the pages", es: "Orden de las páginas" }, options: { name: { en: "By name", es: "Por nombre" }, date: { en: "By date, the oldest first", es: "Por fecha, la más antigua primero" }, given: { en: "As they were chosen", es: "Como se eligieron" } } },
    { id: "paper", type: "select", label: { en: "Page", es: "Página" }, options: { a4: { en: "A4", es: "A4" }, letter: { en: "Letter", es: "Carta" }, image: { en: "As large as each image", es: "Del tamaño de cada imagen" } } },
    { id: "margin", type: "number", label: { en: "Margin, in millimeters", es: "Margen, en milímetros" }, value: "0", min: 0, max: 50 },
  ],
  async run({ files, order, paper, margin }, lang) {
    const mine = ++turn;
    if (!files?.length) throw fail("Choose an image.", "Elige una imagen.");
    if (files.length > MOST) throw fail(`Choose up to ${MOST} images.`, `Elige hasta ${MOST} imágenes.`);
    if (!(margin !== "" && margin >= 0 && margin <= 50)) throw fail("The margin goes from 0 to 50 millimeters.", "El margen va de 0 a 50 milímetros.");
    if (files.reduce((sum, file) => sum + file.size, 0) > 300e6) throw fail("All the images together can take up to 300 MB.", "Todas las imágenes juntas pueden ocupar hasta 300 MB.");
    const sorted = [...files];
    if (order === "name") sorted.sort((a, b) => a.name.localeCompare(b.name, lang, { numeric: true }));
    if (order === "date") sorted.sort((a, b) => a.lastModified - b.lastModified);
    const images = [];
    for (const file of sorted) {
      images.push(await prepare(file));
      if (mine !== turn) throw new Error("Replaced by a newer run");
    }
    const blob = pdf(images, { paper: PAPER[paper], margin: margin * 72 / 25.4 });
    return [{ label: { en: "PDF", es: "PDF" }, value: `${sorted.map((file, i) => `${i + 1}. ${file.name}`).join("\n")}\n\n${bytesOf(blob.size, lang)}`, blob, file: "images.pdf" }];
  },
};
