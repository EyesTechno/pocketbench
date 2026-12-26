import { fail } from "./fail.js";
import { extension } from "./file-type.js";
import { canWrite, keptFormat, openImage, shrink, toFile } from "./image.js";

const LARGEST_ON_SCREEN = 1600;
const QUALITY = 0.92; // For JPEG and WebP. Nobody sees the difference.

// The last image and what was chosen in it, so that another format or language does not lose the work.
let last = { image: "", crop: null };
const identify = ({ name, size, lastModified }) => JSON.stringify([name, size, lastModified]);

// A browser that cannot write the format of the original gets a PNG, which loses nothing.
async function chooseType(format, original) {
  if (format !== "same") return `image/${format}`;
  const type = `image/${keptFormat(original)}`;
  return (await canWrite(type)) ? type : "image/png";
}

function describe(box, { width, height, type }, lang) {
  const size = { en: `${box.width} × ${box.height} px`, es: `${box.width} × ${box.height} px` }[lang];
  const from = { en: `The image has ${width} × ${height}.`, es: `La imagen tiene ${width} × ${height}.` }[lang];
  if (type !== "image/gif") return `${size}\n${from}`;
  const still = { en: "If it moves, only the first picture is kept.", es: "Si se mueve, solo se guarda la primera." };
  return `${size}\n${from}\n${still[lang]}`;
}

export default {
  name: { en: "Crop and rotate an image", es: "Recortar y girar una imagen" },
  about: {
    en: "Keep a part of a photo or a screenshot, with fixed proportions or exact pixels, and turn or flip it",
    es: "Quédate con parte de una foto o una captura, con proporciones fijas o píxeles exactos, y gírala o voltéala",
  },
  category: "images",
  fields: [
    {
      id: "file",
      type: "file",
      accept: "image/*",
      label: { en: "Image (it stays on your device)", es: "Imagen (no sale de tu dispositivo)" },
    },
    {
      id: "format",
      type: "select",
      label: { en: "Save as", es: "Guardar como" },
      options: {
        same: { en: "The same format", es: "El mismo formato" },
        jpeg: { en: "JPEG", es: "JPEG" },
        png: { en: "PNG", es: "PNG" },
        webp: { en: "WebP", es: "WebP" },
      },
    },
  ],

  async run({ file, format }, lang) {
    if (!file) throw fail("Choose an image.", "Elige una imagen.");
    const parts = Promise.all([import("./crop-editor.js"), import("./crop-stage.js")]);
    const image = await openImage(file);
    const type = await chooseType(format, image.type);
    const picture = await image.draw(...shrink(image, LARGEST_ON_SCREEN));
    const [{ cropEditor, firstCrop }, { drawCrop }] = await parts;

    const id = identify(file);
    if (last.image !== id) last = { image: id, crop: firstCrop(image) };
    const { crop } = last;
    return [
      {
        label: { en: "Cropped image", es: "Imagen recortada" },
        value: describe(crop.box, image, lang),
        type,
        file: `${file.name.replace(/\.[^.]*$/, "") || "image"}-crop.${extension(type)}`,
        // A large photo takes a while to write, so it waits until someone wants the file.
        make: async () => toFile(await drawCrop(image, last.crop, type), type, QUALITY),
        preview: (change) =>
          cropEditor({
            picture,
            size: { width: image.width, height: image.height },
            crop,
            lang,
            onChange(changed) {
              last.crop = changed;
              change(describe(changed.box, image, lang));
            },
          }),
      },
    ];
  },
};
