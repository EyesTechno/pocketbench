import { readBytes } from "./bytes.js";
import { fail } from "./fail.js";
import { sniff } from "./file-type.js";
import { LIMIT, writeSize } from "./image.js";
import { cleaners } from "./photo-clean.js";
import { picture } from "./picture.js";
import { zip } from "./zip.js";

const MOST = 50;

const FACTS = {
  place: { en: "Location", es: "Ubicación" },
  taken: { en: "Taken", es: "Tomada" },
  changed: { en: "Changed", es: "Modificada" },
  make: { en: "Camera brand", es: "Marca de la cámara" },
  model: { en: "Camera", es: "Cámara" },
  serial: { en: "Serial number of the camera", es: "Número de serie de la cámara" },
  lens: { en: "Lens", es: "Objetivo" },
  lensSerial: { en: "Serial number of the lens", es: "Número de serie del objetivo" },
  software: { en: "Program", es: "Programa" },
  owner: { en: "Owner", es: "Propietario" },
  author: { en: "Author", es: "Autor" },
  copyright: { en: "Copyright", es: "Copyright" },
  description: { en: "Description", es: "Descripción" },
  comment: { en: "Comment", es: "Comentario" },
};

const BLOCKS = {
  xmp: { en: "Editing data (XMP)", es: "Datos de edición (XMP)" },
  iptc: { en: "Press data (IPTC)", es: "Datos de prensa (IPTC)" },
  comment: { en: "Comment", es: "Comentario" },
  text: { en: "Text", es: "Texto" },
  time: { en: "Date of the last change", es: "Fecha del último cambio" },
  other: { en: "Other data", es: "Otros datos" },
  after: {
    en: "Data after the picture, such as the video of a moving photo",
    es: "Datos después de la imagen, como el vídeo de una foto con movimiento",
  },
};

const EXIF = { en: "Camera data (Exif)", es: "Datos de la cámara (Exif)" };
const MAKER = { en: "Private data of the camera brand", es: "Datos privados de la marca de la cámara" };

const THUMBNAIL = {
  en: "A small copy of the photo, which can show what was cropped",
  es: "Una copia pequeña de la foto, que puede mostrar lo que se recortó",
};

const EMPTY_EXIF = 50;

// Dates have colons in Exif, as in 2026:01:31 10:00:00.
const writeFact = (value) => value.replace(/\s+/g, " ").replace(/^(\d{4}):(\d\d):(\d\d)\b/, "$1-$2-$3");

function describeExif(exif, lang) {
  const lines = Object.entries(FACTS)
    .filter(([key]) => exif[key])
    .map(([key, name]) => `${name[lang]}: ${writeFact(exif[key])}`);
  if (exif.thumbnail) lines.push(THUMBNAIL[lang]);
  if (exif.maker) lines.push(`${MAKER[lang]}: ${writeSize(exif.maker, lang)}`);
  return lines;
}

// The size of each kind of hidden data. The ones with the same name count together.
function describeBlocks(blocks, lang) {
  const sizes = new Map();
  for (const { kind, size, title } of blocks) {
    if (!BLOCKS[kind]) continue;
    const name = title ? `${BLOCKS[kind][lang]} "${title}"` : BLOCKS[kind][lang];
    sizes.set(name, (sizes.get(name) || 0) + size);
  }
  return [...sizes].map(([name, size]) => `${name}: ${writeSize(size, lang)}`);
}

async function read(file) {
  const { name, size } = file;
  if (size > LIMIT) {
    throw fail(`${name} is too large: the limit is 50 MB.`, `${name} es demasiado grande: el límite son 50 MB.`);
  }
  const bytes = await readBytes(file);
  const type = sniff(bytes);
  if (!cleaners[type]) {
    throw fail(
      `${name} is not a JPEG, PNG or WebP. To clean another image, convert it with the image converter: ` +
        "that also removes the hidden data.",
      `${name} no es JPEG, PNG ni WebP. Para limpiar otra imagen, conviértela con el conversor de imágenes: ` +
        "también quita los datos ocultos.",
    );
  }
  try {
    return { type, ...cleaners[type](bytes) };
  } catch {
    throw fail(`${name} is damaged.`, `${name} está dañado.`);
  }
}

async function clean(file, lang) {
  const { type, parts, blocks, exif } = await read(file);
  const label = { en: file.name, es: file.name };
  const lines = [...describeExif(exif, lang), ...describeBlocks(blocks, lang)];
  const hasExif = blocks.some(({ kind, size }) => kind === "exif" && size > EMPTY_EXIF);
  if (!lines.length && hasExif) lines.push(EXIF[lang]);
  // A photo that only says which way up it goes is already clean.
  if (!lines.length) {
    return { label, value: { en: "Clean: it has no hidden data.", es: "Limpia: no tiene datos ocultos." }[lang] };
  }
  const blob = new Blob(parts, { type });
  const title = { en: "Found and removed", es: "Encontrado y quitado" }[lang];
  const ending = { en: "clean", es: "limpia" }[lang];
  return {
    label,
    value: [`${title}:`, ...lines.map((line) => `- ${line}`)].join("\n"),
    blob,
    file: file.name.replace(/(\.[^.]*)?$/, (extension) => `-${ending}${extension}`),
    preview: () => picture(blob, file.name),
  };
}

const pack = async (photos) =>
  zip(await Promise.all(photos.map(async ({ file, blob }) => ({ name: file, bytes: await readBytes(blob) }))));

export default {
  name: { en: "Remove photo metadata", es: "Quitar los metadatos de una foto" },
  about: {
    en: "See and remove the location, camera, dates and other hidden data, without losing quality",
    es: "Mira y quita la ubicación, la cámara, las fechas y otros datos ocultos, sin perder calidad",
  },
  category: "images",
  fields: [
    {
      id: "files",
      type: "file",
      multiple: true,
      accept: "image/jpeg,image/png,image/webp",
      label: {
        en: "JPEG, PNG or WebP photos (they stay on your device)",
        es: "Fotos JPEG, PNG o WebP (no salen de tu dispositivo)",
      },
    },
  ],

  async run({ files }, lang) {
    if (!files?.length) throw fail("Choose a photo.", "Elige una foto.");
    if (files.length > MOST) throw fail(`Choose up to ${MOST} photos at once.`, `Elige hasta ${MOST} fotos a la vez.`);
    const parts = [];
    for (const file of files) {
      try {
        parts.push(await clean(file, lang));
      } catch (error) {
        if (!error.text || files.length === 1) throw error;
        parts.push({ label: { en: file.name, es: file.name }, value: error.text[lang] });
      }
    }
    const done = parts.filter((part) => part.blob);
    if (done.length > 1) {
      parts.unshift({
        label: { en: "All the clean photos, in a ZIP", es: "Todas las fotos limpias, en un ZIP" },
        value: `${done.length} / ${files.length}`,
        blob: await pack(done),

        file: "photos.zip",
      });
    }
    return parts;
  },
};
