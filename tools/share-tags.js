import { fail } from "./fail.js";
import { findProblems } from "./share-problems.js";
import { readPage } from "./share-read.js";

const LIMIT = 2e6;
const isWriting = ({ mode }) => mode === "write";

const escape = (text) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const clean = (text) => text.replace(/\s+/g, " ").trim();

function writeTags(page) {
  const { title, description, url, image, card, others = [] } = page;
  const size = image ? page.size : undefined;
  const tags = [
    ["title", page.pageTitle || title],
    ["name", "description", page.pageDescription || description],
    ["link", url],
    ["property", "og:type", page.kind],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:url", url],
    ["property", "og:site_name", page.site],
    ["property", "og:image", image],
    ["property", "og:image:width", size && String(size.width)],
    ["property", "og:image:height", size && String(size.height)],
    ["property", "og:image:alt", image && page.alt],
    // X takes the rest from the ones above.
    ["name", "twitter:card", card],
    ...others,
  ];
  const lines = tags
    .filter((tag) => tag.at(-1))
    .map(([kind, ...rest]) => {
      const [name, content = ""] = rest.map(escape);
      if (kind === "title") return `<title>${name}</title>`;
      if (kind === "link") return `<link rel="canonical" href="${name}">`;
      return `<meta ${kind}="${name}" content="${content}">`;
    });
  return lines.join("\n");
}

function pageOfFields({ title, description, url, image, alt, site, kind, card }) {
  if (!title.trim()) throw fail("Write the title of the page.", "Escribe el título de la página.");
  const texts = { title, description, url, image, alt, site };
  return { ...Object.fromEntries(Object.entries(texts).map(([name, text]) => [name, clean(text)])), kind, card };
}

function pageOfHtml({ html }) {
  if (!html.trim()) {
    throw fail(
      "Paste the HTML of the page. In the browser, Ctrl+U shows it.",
      "Pega el HTML de la página. En el navegador, Ctrl+U lo muestra.",
    );
  }
  if (html.length > LIMIT) {
    throw fail(
      "This page is too long: the limit is 2,000,000 characters. What is inside <head> is enough.",
      "Esta página es demasiado larga: el límite son 2.000.000 de caracteres. Basta con lo que hay dentro de <head>.",
    );
  }
  const page = readPage(html);
  if (!page.title && !page.description && !page.image) {
    throw fail(
      "This HTML has no title, no description and no image. Paste the part inside <head>.",
      "Este HTML no tiene título, descripción ni imagen. Pega la parte de dentro de <head>.",
    );
  }
  return page;
}

async function measure(file) {
  const { openImage } = await import("./image.js");
  const { width, height, type } = await openImage(file);
  return { width: Math.round(width), height: Math.round(height), type, bytes: file.size };
}

export default {
  name: { en: "Meta tags to share a page", es: "Etiquetas para compartir una página" },
  about: {
    en: "Write the Open Graph tags that give a link its title, text and image, or check those of a page",
    es: "Escribe las etiquetas Open Graph que dan a un enlace su título, texto e imagen, o revisa las de una página",
  },
  category: "web",
  file: "tags.html",
  fields: [
    {
      id: "mode",
      type: "select",
      label: { en: "Action", es: "Acción" },
      options: {
        write: { en: "Write the tags", es: "Escribir las etiquetas" },
        check: { en: "Check the ones of a page", es: "Revisar las de una página" },
      },
    },
    {
      id: "html",
      type: "textarea",
      when: ({ mode }) => mode === "check",
      label: { en: "HTML of the page", es: "HTML de la página" },
      example:
        '<head>\n<title>Bread in one hour | Home oven</title>\n<meta property="og:title" content="Bread in one hour">\n' +
        '<meta property="og:image" content="/bread.jpg">\n</head>',
    },
    {
      id: "title",
      type: "text",
      when: isWriting,
      label: { en: "Title", es: "Título" },
      example: "Bread in one hour",
    },
    {
      id: "description",
      type: "text",
      when: isWriting,
      label: { en: "Description", es: "Descripción" },
      example: "Four ingredients, one bowl and no kneading.",
    },
    {
      id: "url",
      type: "text",
      when: isWriting,
      label: { en: "Address of the page", es: "Dirección de la página" },
      example: "https://example.com/bread",
    },
    {
      id: "image",
      type: "text",
      when: isWriting,
      label: { en: "Address of the image", es: "Dirección de la imagen" },
      example: "https://example.com/bread.jpg",
    },
    {
      id: "alt",
      type: "text",
      when: isWriting,
      label: { en: "What the image shows (optional)", es: "Qué muestra la imagen (opcional)" },
      example: "A round loaf on a wooden table",
    },
    {
      id: "site",
      type: "text",
      when: isWriting,
      label: { en: "Name of the site (optional)", es: "Nombre del sitio (opcional)" },
      example: "Home oven",
    },
    {
      id: "kind",
      type: "select",
      when: isWriting,
      label: { en: "The page is", es: "La página es" },
      options: {
        website: { en: "A page of a site", es: "Una página de un sitio" },
        article: { en: "An article", es: "Un artículo" },
      },
    },
    {
      id: "card",
      type: "select",
      when: isWriting,
      label: { en: "Image on X", es: "Imagen en X" },
      options: {
        summary_large_image: { en: "Large", es: "Grande" },
        summary: { en: "Small, at the side", es: "Pequeña, a un lado" },
      },
    },
    {
      id: "picture",
      type: "file",
      accept: "image/*",
      label: {
        en: "The image, to see it here and check it (optional; it stays on your device)",
        es: "La imagen, para verla aquí y revisarla (opcional; no sale de tu dispositivo)",
      },
    },
  ],

  async run(values, lang) {
    const page = isWriting(values) ? pageOfFields(values) : pageOfHtml(values);
    const { picture } = values;
    const size = picture ? await measure(picture) : page.size;
    const problems = findProblems({ ...page, size }).map((problem) => `- ${problem[lang]}`);
    const cards = await import("./share-cards.js");
    const advice = {
      label: { en: "To improve", es: "Para mejorar" },
      value: problems.join("\n") || { en: "Nothing: it has everything.", es: "Nada: lo tiene todo." }[lang],
    };
    const tags = { label: { en: "Tags", es: "Etiquetas" }, value: writeTags({ ...page, size }) };
    // What someone came for goes first, with the cards over it.
    const [first, second] = isWriting(values) ? [tags, advice] : [advice, tags];
    return [{ ...first, preview: () => cards.drawCards(page, picture, lang) }, second];
  },
};
