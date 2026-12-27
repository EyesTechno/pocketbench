import { deflate, readBytes, utf8 } from "./bytes.js";
import { readExif } from "./exif.js";
import { fail } from "./fail.js";
import { sniff } from "./file-type.js";
import { writeSize, openImage } from "./image.js";
import { cleaners } from "./photo-clean.js";
import { joinPieces, readPiece } from "./photo-profile.js";

const MOST = 100;
const LARGEST = 300e6;
const PAPER = { a4: [595.28, 841.89], letter: [612, 792] };
const POINTS_PER_INCH = 72;
const MM_PER_INCH = 25.4;

const isStartOfFrame = (mark) => mark >= 0xc0 && mark <= 0xc2;
const isExif = (mark, bytes, at) => mark === 0xe1 && bytes[at + 4] === 69;

// Size, components, turn and profile of a JPEG, to put it in the PDF as it is. Nothing if the PDF could show it with
// other colors.
export function readJpeg(bytes) {
  const short = (at) => (bytes[at] << 8) | bytes[at + 1];
  const pieces = [];
  let turn = 1;
  let at = 2;
  while (at + 9 < bytes.length && bytes[at] === 0xff) {
    const mark = bytes[at + 1];
    if (mark === 0xff) {
      at++;
      continue;
    }
    const end = at + 2 + short(at + 2);
    if (isExif(mark, bytes, at)) turn = readExif(bytes.subarray(at + 10, end)).turn || turn;
    const piece = readPiece(bytes, at, end);
    if (piece) pieces.push(piece);
    if (isStartOfFrame(mark)) {
      const [bits, components] = [bytes[at + 4], bytes[at + 9]];
      if (bits !== 8 || ![1, 3].includes(components)) return null;
      const gray = components === 1;
      return { height: short(at + 5), width: short(at + 7), gray, turn, profile: joinPieces(pieces, gray) };
    }
    if (mark === 0xda) return null;
    at = end;
  }
  return null;
}

// How each camera turn places the image in a page of 1 × 1.
const TURNS = {
  1: [1, 0, 0, 1, 0, 0],
  2: [-1, 0, 0, 1, 1, 0],
  3: [-1, 0, 0, -1, 1, 1],
  4: [1, 0, 0, -1, 0, 1],
  5: [0, -1, -1, 0, 1, 1],
  6: [0, -1, 1, 0, 0, 1],
  7: [0, 1, 1, 0, 0, 0],
  8: [0, 1, -1, 0, 1, 0],
};

const writeNumber = (value) => String(Number(value.toFixed(3)));

// The size of the page and what draws the image in the middle of it.
function layOut(image, paper, margin) {
  const isOnItsSide = image.turn > 4;
  const width = isOnItsSide ? image.height : image.width;
  const height = isOnItsSide ? image.width : image.height;
  // Pages as large as the image use 96 points per inch, like a browser, up to the 200 inches that readers take.
  const shrink = Math.min(0.75, 14400 / Math.max(width, height));
  let page = [width * shrink + 2 * margin, height * shrink + 2 * margin];
  if (paper) page = width > height ? [...paper].reverse() : paper;
  const scale = Math.min((page[0] - 2 * margin) / width, (page[1] - 2 * margin) / height);
  const drawn = [width * scale, height * scale];
  const [a, b, c, d, x, y] = TURNS[image.turn] || TURNS[1];
  const place = [
    a * drawn[0],
    b * drawn[1],
    c * drawn[0],
    d * drawn[1],
    x * drawn[0] + (page[0] - drawn[0]) / 2,
    y * drawn[1] + (page[1] - drawn[1]) / 2,
  ];
  return { page, draw: `q ${place.map(writeNumber).join(" ")} cm /I Do Q` };
}

// `profile` is the number of the object with the profile of the image, if it has one.
function writeImage({ width, height, gray, filter, bytes }, profile) {
  const columns = `/DecodeParms << /Predictor 15 /Colors 3 /Columns ${width} >>`;
  const colors = profile ? `[/ICCBased ${profile} 0 R]` : `/Device${gray ? "Gray" : "RGB"}`;
  const head = [
    "<< /Type /XObject /Subtype /Image",
    `/Width ${width} /Height ${height}`,
    `/ColorSpace ${colors} /BitsPerComponent 8`,
    `/Filter /${filter}`,
    ...(filter === "FlateDecode" ? [columns] : []),
    `/Length ${bytes.length} >>`,
  ];
  return [`${head.join(" ")}\nstream\n`, bytes, "\nendstream"];
}

const writeProfile = ({ profile, gray }) => [`<< /N ${gray ? 1 : 3} /Length ${profile.length} >>\nstream\n`, profile];

// `images` has { width, height, turn, gray, profile, filter, bytes }. `paper` is a size in points, or nothing for pages
// as large as each image.
export function pdf(images, { paper, margin = 0 }) {
  const parts = [];
  const places = []; // Where each object starts.
  let size = 0;
  const add = (...pieces) => {
    for (const piece of pieces) {
      const bytes = typeof piece === "string" ? utf8(piece) : piece;
      parts.push(bytes);
      size += bytes.length;
    }
  };
  const addObject = (...pieces) => {
    places.push(size);
    add(`${places.length} 0 obj\n`, ...pieces, "\nendobj\n");
  };

  add("%PDF-1.4\n%", Uint8Array.of(226, 227, 207, 211), "\n");
  addObject("<< /Type /Catalog /Pages 2 0 R >>");
  // Each image takes three objects: the page, what it draws and the image. The profiles go after all of them.
  const kids = images.map((_, i) => `${3 + i * 3} 0 R`);
  addObject(`<< /Type /Pages /Count ${images.length} /Kids [${kids.join(" ")}] >>`);
  const withProfile = images.filter(({ profile }) => profile);
  const firstProfile = 3 + images.length * 3;
  for (const image of images) {
    const id = places.length + 1;
    const { page, draw } = layOut(image, paper, margin);
    const box = `/MediaBox [0 0 ${page.map(writeNumber).join(" ")}]`;
    const content = `/Resources << /XObject << /I ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R`;
    addObject(`<< /Type /Page /Parent 2 0 R ${box} ${content} >>`);
    addObject(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    addObject(...writeImage(image, image.profile && firstProfile + withProfile.indexOf(image)));
  }
  for (const image of withProfile) addObject(...writeProfile(image), "\nendstream");

  const start = size;
  const count = places.length + 1;
  const table = places.map((place) => `${String(place).padStart(10, "0")} 00000 n \n`);
  add(`xref\n0 ${count}\n0000000000 65535 f \n${table.join("")}`);
  add(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

// A photo as it is, without its location or other hidden data. Undefined if it has to be drawn.
async function keepJpeg(bytes) {
  const known = sniff(bytes) === "image/jpeg" && readJpeg(bytes);
  if (!known) return;
  try {
    const { parts } = cleaners["image/jpeg"](bytes);
    return { ...known, filter: "DCTDecode", bytes: await readBytes(new Blob(parts)) };
  } catch {
    // The browser may still open it.
  }
}

// The colors of the points, without transparency. Each row holds how it changes from the one above, which takes less.
function packRows(data, width, height) {
  const UP = 2;
  const length = width * 3 + 1;
  const rows = new Uint8Array(length * height);
  for (let y = 0; y < height; y++) {
    rows[y * length] = UP;
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4;
      const to = y * length + 1 + x * 3;
      for (let part = 0; part < 3; part++) {
        const above = y ? data[from + part - width * 4] : 0;
        rows[to + part] = data[from + part] - above;
      }
    }
  }
  return rows;
}

async function prepare(file) {
  const photo = await keepJpeg(await readBytes(file));
  if (photo) return photo;
  const image = await openImage(file);
  const { width, height } = image;
  const canvas = await image.draw(width, height, "#fff");
  const { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
  const bytes = await deflate(packRows(data, width, height));
  return { width, height, turn: 1, filter: "FlateDecode", bytes };
}

function sortFiles(files, order, lang) {
  if (order === "name") return [...files].sort((a, b) => a.name.localeCompare(b.name, lang, { numeric: true }));
  if (order === "date") return [...files].sort((a, b) => a.lastModified - b.lastModified);
  return files;
}

let lastRun = 0;

export default {
  name: { en: "Images to PDF", es: "Imágenes a PDF" },
  about: {
    en: "Put photos, scans or screenshots in one PDF, a page for each, without losing quality",
    es: "Junta fotos, escaneos o capturas en un PDF, una por página, sin perder calidad",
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
      id: "order",
      type: "select",
      label: { en: "Order of the pages", es: "Orden de las páginas" },
      options: {
        name: { en: "By name", es: "Por nombre" },
        date: { en: "By date, the oldest first", es: "Por fecha, de antigua a nueva" },
        given: { en: "As they were chosen", es: "Como se eligieron" },
      },
    },
    {
      id: "paper",
      type: "select",
      label: { en: "Page", es: "Página" },
      options: {
        a4: { en: "A4", es: "A4" },
        letter: { en: "Letter", es: "Carta" },
        image: { en: "As large as each image", es: "Del tamaño de cada imagen" },
      },
    },
    {
      id: "margin",
      type: "number",
      label: { en: "Margin, in millimeters", es: "Margen, en milímetros" },
      value: "0",
      min: 0,
      max: 50,
    },
  ],

  async run({ files, order, paper, margin }, lang) {
    lastRun++;
    const thisRun = lastRun;
    if (!files?.length) throw fail("Choose an image.", "Elige una imagen.");
    if (files.length > MOST) throw fail(`Choose up to ${MOST} images.`, `Elige hasta ${MOST} imágenes.`);
    if (!(margin !== "" && margin >= 0 && margin <= 50)) {
      throw fail("The margin goes from 0 to 50 millimeters.", "El margen va de 0 a 50 milímetros.");
    }
    if (files.reduce((sum, file) => sum + file.size, 0) > LARGEST) {
      throw fail(
        "All the images together can take up to 300 MB.",
        "Todas las imágenes juntas pueden ocupar hasta 300 MB.",
      );
    }
    const sorted = sortFiles([...files], order, lang);
    const images = [];
    for (const file of sorted) {
      images.push(await prepare(file));
      if (thisRun !== lastRun) throw new Error("Replaced by a newer run");
    }
    const blob = pdf(images, { paper: PAPER[paper], margin: (margin * POINTS_PER_INCH) / MM_PER_INCH });
    const pages = sorted.map((file, i) => `${i + 1}. ${file.name}`);
    return [
      {
        label: { en: "PDF", es: "PDF" },
        value: `${pages.join("\n")}\n\n${writeSize(blob.size, lang)}`,
        blob,
        file: "images.pdf",
      },
    ];
  },
};
