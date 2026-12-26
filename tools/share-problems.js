// What makes a shared page look bad, from what the sites that show links say in their own guides.

const LONGEST_TITLE = 70;
const LONGEST_DESCRIPTION = 200;
const LARGE = { width: 1200, height: 630 };
const SMALL_WIDTH = 600; // Under this, Facebook shows a small image at the side.
const LEAST = 200; // Under this, it shows none.
const MOST_BYTES = 5e6;
const MOST_BYTES_IN_CHATS = 6e5; // WhatsApp leaves out larger ones.
const SHAPES = [1.5, 2.1]; // Width between height, around the 1.91 that they cut to.

const both = (en, es) => ({ en, es });

const NO_SVG = both(
  "They do not show SVG images. Use a JPEG or a PNG.",
  "No muestran imágenes SVG. Usa un JPEG o un PNG.",
);

const isFullAddress = (address) => URL.canParse(address) && /^https?:$/.test(new URL(address).protocol);

function* checkTexts({ title, description }) {
  if (!title) yield both("It has no title.", "No tiene título.");
  else if ([...title].length > LONGEST_TITLE) {
    yield both(
      `The title has ${[...title].length} characters, and it gets cut after about ${LONGEST_TITLE}.`,
      `El título tiene ${[...title].length} caracteres, y se corta a partir de unos ${LONGEST_TITLE}.`,
    );
  }
  if (!description) {
    yield both(
      "Without a description, each site shows none or picks some text of the page.",
      "Sin descripción, cada sitio no muestra ninguna o escoge un texto de la página.",
    );
  } else if ([...description].length > LONGEST_DESCRIPTION) {
    yield both(
      `The description has ${[...description].length} characters, and it gets cut after about ${LONGEST_DESCRIPTION}.`,
      `La descripción tiene ${[...description].length} caracteres, y se corta a partir de unos ${LONGEST_DESCRIPTION}.`,
    );
  }
}

function* checkAddresses({ url, image }) {
  if (!url) {
    yield both(
      "Without its address, the same page with ?utm_source= and the like counts as another one.",
      "Sin su dirección, la misma página con ?utm_source= y similares cuenta como otra.",
    );
  } else if (!isFullAddress(url)) {
    yield both(
      "The address of the page has to be complete, starting with https://",
      "La dirección de la página tiene que estar completa y empezar por https://",
    );
  }
  if (!image)
    return yield both(
      "It has no image, so the link goes unnoticed.",
      "No tiene imagen, y el enlace pasa desapercibido.",
    );
  if (!isFullAddress(image)) {
    yield both(
      `The address of the image has to be complete, starting with https:// Now it is ${image}`,
      `La dirección de la imagen tiene que estar completa y empezar por https:// Ahora es ${image}`,
    );
  } else if (image.startsWith("http:")) {
    yield both(
      "Put the image in https://: some sites ignore the others.",
      "Pon la imagen en https://: algunos sitios ignoran las demás.",
    );
  }
  if (/\.svg(?:[?#]|$)/i.test(image)) {
    yield NO_SVG;
  }
}

function* checkSize({ width, height, bytes, type }) {
  const size = `${width} × ${height}`;
  const best = `${LARGE.width} × ${LARGE.height}`;
  if (width < LEAST || height < LEAST) {
    yield both(
      `The image is too small (${size}) and may not appear. Use ${best}.`,
      `La imagen es demasiado pequeña (${size}) y puede no salir. Usa ${best}.`,
    );
  } else if (width < SMALL_WIDTH) {
    yield both(
      `With ${size}, the image goes small, at the side. For a large one, use ${best}.`,
      `Con ${size}, la imagen sale pequeña, a un lado. Para una grande, usa ${best}.`,
    );
  } else if (width / height < SHAPES[0] || width / height > SHAPES[1]) {
    yield both(
      `They cut the image to the shape of ${best}, and it has ${size}. Keep what matters in the middle.`,
      `Recortan la imagen a la forma de ${best}, y tiene ${size}. Deja lo importante en el centro.`,
    );
  }
  if (bytes > MOST_BYTES) {
    yield both(
      "The image takes more than 5 MB, and some sites ignore it.",
      "La imagen ocupa más de 5 MB, y algunos sitios la ignoran.",
    );
  } else if (bytes > MOST_BYTES_IN_CHATS) {
    yield both(
      "The image takes more than 600 KB, and WhatsApp may leave it out.",
      "La imagen ocupa más de 600 KB, y WhatsApp puede no mostrarla.",
    );
  }
  if (type === "image/svg+xml") yield NO_SVG;
}

// `tags` are the ones that a page already has.
function* checkTags({ tags, title, description, image }) {
  const missing = Object.entries({
    "og:title": title,
    "og:description": description,
    "og:image": image,
    "twitter:card": title,
  })
    .filter(([name, value]) => value && !tags.has(name))
    .map(([name]) => name);
  if (missing.length) {
    const list = missing.join(", ");
    yield both(
      `These tags are missing: ${list}. The ones below have them.`,
      `Faltan estas etiquetas: ${list}. Las de abajo las tienen.`,
    );
  }
  const misnamed = [...tags]
    .filter(([name, { attribute }]) => name.startsWith("og:") && attribute === "name")
    .map(([name]) => name);
  if (misnamed.length) {
    const list = misnamed.join(", ");
    yield both(
      `These need property= in place of name=: ${list}.`,
      `Estas necesitan property= en lugar de name=: ${list}.`,
    );
  }
}

export function findProblems(page) {
  const problems = [...checkTexts(page), ...checkAddresses(page)];
  if (page.size) problems.push(...checkSize(page.size));
  if (page.tags) problems.push(...checkTags(page));
  // An SVG can show in its address and in its file.
  return problems.filter((problem, i) => problems.indexOf(problem) === i);
}
