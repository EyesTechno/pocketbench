import { fail } from "./fail.js";
import { sniff } from "./file-type.js";
import { bytesOf, LIMIT } from "./image.js";
import { cleaners } from "./photo-clean.js";
import { picture } from "./picture.js";
import { zip } from "./zip.js";

const MOST = 50;
const FACTS = {
  place: ["Location", "Ubicación"], taken: ["Taken", "Tomada"], changed: ["Changed", "Modificada"], make: ["Camera brand", "Marca de la cámara"], model: ["Camera", "Cámara"], serial: ["Serial number of the camera", "Número de serie de la cámara"],
  lens: ["Lens", "Objetivo"], lensSerial: ["Serial number of the lens", "Número de serie del objetivo"], software: ["Program", "Programa"], owner: ["Owner", "Propietario"], author: ["Author", "Autor"], copyright: ["Copyright", "Copyright"], description: ["Description", "Descripción"], comment: ["Comment", "Comentario"],
};
const BLOCKS = {
  xmp: ["Editing data (XMP)", "Datos de edición (XMP)"], iptc: ["Press data (IPTC)", "Datos de prensa (IPTC)"], comment: ["Comment", "Comentario"], text: ["Text", "Texto"], time: ["Date of the last change", "Fecha del último cambio"], other: ["Other data", "Otros datos"],
  after: ["Data after the picture, such as the video of a moving photo", "Datos después de la imagen, como el vídeo de una foto con movimiento"],
};

async function clean(file, lang) {
  const say = (en, es) => ({ en, es })[lang], name = file.name;
  if (file.size > LIMIT) throw fail(`${name} is too large: the limit is 50 MB.`, `${name} es demasiado grande: el límite son 50 MB.`);
  const bytes = new Uint8Array(await file.arrayBuffer()), type = sniff(bytes);
  if (!cleaners[type]) throw fail(`${name} is not a JPEG, PNG or WebP. To clean another image, convert it with the image converter: that also removes the hidden data.`, `${name} no es JPEG, PNG ni WebP. Para limpiar otra imagen, conviértela con el conversor de imágenes: también quita los datos ocultos.`);
  let result;
  try { result = cleaners[type](bytes); } catch { throw fail(`${name} is damaged.`, `${name} está dañado.`); }
  const { parts, blocks, exif } = result, pick = ([en, es]) => say(en, es), lines = Object.entries(FACTS).filter(([key]) => exif[key]).map(([key, title]) => `${pick(title)}: ${exif[key].replace(/\s+/g, " ").replace(/^(\d{4}):(\d\d):(\d\d)\b/, "$1-$2-$3")}`);
  if (exif.thumbnail) lines.push(say("A small copy of the photo, which can show what was cropped", "Una copia pequeña de la foto, que puede mostrar lo que se recortó"));
  if (exif.maker) lines.push(`${say("Private data of the camera brand", "Datos privados de la marca de la cámara")}: ${bytesOf(exif.maker, lang)}`);
  const rest = {};
  for (const { kind, size, title } of blocks) if (BLOCKS[kind]) { const key = pick(BLOCKS[kind]) + (title ? ` "${title}"` : ""); rest[key] = (rest[key] || 0) + size; }
  for (const [key, size] of Object.entries(rest)) lines.push(`${key}: ${bytesOf(size, lang)}`);
  const label = { en: name, es: name };
  if (!lines.length && blocks.some(({ kind, size }) => kind === "exif" && size > 50)) lines.push(say("Camera data (Exif)", "Datos de la cámara (Exif)"));
  // A photo that only says which way up it goes is already clean.
  if (!lines.length) return { label, value: say("Clean: it has no hidden data.", "Limpia: no tiene datos ocultos.") };
  const blob = new Blob(parts, { type });
  return { label, value: `${say("Found and removed", "Encontrado y quitado")}:\n${lines.map((line) => `- ${line}`).join("\n")}`, blob, file: name.replace(/(\.[^.]*)?$/, (end) => `-${say("clean", "limpia")}${end}`), preview: () => picture(blob, name) };
}

export default {
  name: { en: "Remove photo metadata", es: "Quitar los metadatos de una foto" },
  about: { en: "See and remove the location, camera, dates and other hidden data, without losing quality", es: "Mira y quita la ubicación, la cámara, las fechas y otros datos ocultos, sin perder calidad" },
  category: "images",
  fields: [{ id: "files", type: "file", multiple: true, accept: "image/jpeg,image/png,image/webp", label: { en: "JPEG, PNG or WebP photos (they stay on your device)", es: "Fotos JPEG, PNG o WebP (no salen de tu dispositivo)" } }],
  async run({ files }, lang) {
    if (!files?.length) throw fail("Choose a photo.", "Elige una foto.");
    if (files.length > MOST) throw fail(`Choose up to ${MOST} photos at once.`, `Elige hasta ${MOST} fotos a la vez.`);
    const parts = [];
    for (const file of files) {
      try { parts.push(await clean(file, lang)); } catch (error) { if (!error.text || files.length === 1) throw error; parts.push({ label: { en: file.name, es: file.name }, value: error.text[lang] }); }
    }
    const done = parts.filter((part) => part.blob);
    if (done.length > 1) parts.unshift({ label: { en: "All the clean photos, in a ZIP", es: "Todas las fotos limpias, en un ZIP" }, value: `${done.length} / ${files.length}`, blob: zip(await Promise.all(done.map(async ({ file, blob }) => ({ name: file, bytes: new Uint8Array(await blob.arrayBuffer()) })))), file: "photos.zip" });
    return parts;
  },
};
