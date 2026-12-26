import { readBytes } from "./bytes.js";
import { fail } from "./fail.js";
import { writeSize } from "./image.js";
import { readRanges } from "./pdf-ranges.js";

const MOST_FILES = 100;
const LARGEST = 300e6;
const MOST_BUTTONS = 12; // With more documents than these, only the ZIP.

const LOSSES = {
  damage: {
    en: "Part of a file is damaged and could not be read. Look at the result before you use it.",
    es: "Parte de un archivo está dañada y no se ha podido leer. Mira el resultado antes de usarlo.",
  },
  links: {
    en: "The links to pages that are not here are gone.",
    es: "Se han quitado los enlaces a páginas que no están.",
  },
  tags: {
    en: "The tags that screen readers use stay only if a document goes alone and with all its pages.",
    es: "Las marcas para lectores de pantalla solo se conservan si un documento va solo y con todas sus páginas.",
  },
  signatures: {
    en: "Digital signatures are gone, because they only hold for the original. Their picture stays.",
    es: "Se han quitado las firmas digitales, que solo valen para el original. Su imagen se queda.",
  },
  attachments: {
    en: "The files attached to a document stay only if all its pages do.",
    es: "Los archivos adjuntos de un documento solo se conservan si están todas sus páginas.",
  },
  start: {
    en: "What a document does when it opens, such as its scripts, is gone.",
    es: "Se ha quitado lo que hace un documento al abrirse, como sus scripts.",
  },
  xfa: {
    en: "A form in the XFA format of Adobe keeps only its normal fields.",
    es: "Un formulario en el formato XFA de Adobe solo conserva sus campos normales.",
  },
};

const opened = new WeakMap();
let lastRun = 0;

// Another option does not read the same file again.
async function open(file) {
  if (!opened.has(file)) {
    const { openPdf } = await import("./pdf-open.js");
    opened.set(file, await openPdf(await readBytes(file), file.name));
  }
  return opened.get(file);
}

function checkFiles(files) {
  if (!files?.length) throw fail("Choose a PDF.", "Elige un PDF.");
  if (files.length > MOST_FILES) throw fail(`Choose up to ${MOST_FILES} files.`, `Elige hasta ${MOST_FILES} archivos.`);
  if (files.reduce((sum, file) => sum + file.size, 0) > LARGEST) {
    throw fail(
      "All the files together can take up to 300 MB.",
      "Todos los archivos juntos pueden ocupar hasta 300 MB.",
    );
  }
}

function checkRepeated(pages) {
  const repeated = pages.find((page, i) => pages.indexOf(page) !== i);
  if (repeated === undefined) return;
  throw fail(`Page ${repeated} is twice. Leave it once.`, `La página ${repeated} está dos veces. Déjala una vez.`);
}

function sortFiles(files, order, lang) {
  if (order === "name") return files.toSorted((a, b) => a.name.localeCompare(b.name, lang, { numeric: true }));
  if (order === "date") return files.toSorted((a, b) => a.lastModified - b.lastModified);
  return files;
}

// The pages of all the files, one after another, as { file, index }, and a line that says which ones each file has.
function numberPages(files, documents, lang) {
  const all = [];
  const lines = files.map((file, i) => {
    const first = all.length + 1;
    all.push(...documents[i].pages.map((_, index) => ({ file: documents[i], index })));
    const range = first === all.length ? `${first}` : `${first}-${all.length}`;
    return `${{ en: "Pages", es: "Páginas" }[lang]} ${range}: ${file.name}`;
  });
  return { all, lines };
}

// The pages of each new document.
function splitPages({ result, pages }, count) {
  const ranges = readRanges(pages, count);
  if (result === "range") return ranges;
  return result === "page" ? ranges.flat().map((page) => [page]) : [ranges.flat()];
}

function nameResult(files, lang) {
  if (files.length > 1) return { en: "joined", es: "unidos" }[lang];
  const name = files[0].name.replace(/\.pdf$/i, "") || "document";
  return `${name}-${{ en: "pages", es: "páginas" }[lang]}`;
}

function describe(pages, size, lang) {
  const number = pages.length;
  const words = { en: number === 1 ? "page" : "pages", es: number === 1 ? "página" : "páginas" };
  const list = number > 1 ? "" : ` (${pages[0]})`;
  return `${number} ${words[lang]}${list}, ${writeSize(size, lang)}`;
}

async function makeParts(made, name, lang) {
  if (made.length === 1) {
    const [{ pages, blob }] = made;
    return [{ label: { en: "PDF", es: "PDF" }, value: describe(pages, blob.size, lang), blob, file: `${name}.pdf` }];
  }
  const { zip } = await import("./zip.js");
  const digits = String(made.length).length;
  const files = made.map(({ pages, blob }, i) => ({
    name: `${name}-${String(i + 1).padStart(digits, "0")}.pdf`,
    pages,
    blob,
  }));
  const all = {
    label: { en: "All of them, in a ZIP", es: "Todos, en un ZIP" },
    value: { en: `${made.length} documents`, es: `${made.length} documentos` }[lang],
    type: "application/zip",
    make: async () =>
      zip(await Promise.all(files.map(async ({ name, blob }) => ({ name, bytes: await readBytes(blob) })))),
    file: `${name}.zip`,
  };
  if (files.length > MOST_BUTTONS) return [all];
  const single = files.map(({ name, pages, blob }) => ({
    label: { en: name, es: name },
    value: describe(pages, blob.size, lang),
    blob,
    file: name,
  }));
  return [all, ...single];
}

async function makeDocument(pages, all, toTurn, turn) {
  const { joinPages } = await import("./pdf-join.js");
  return joinPages(pages.map((page) => ({ ...all[page - 1], turn: toTurn.has(page) ? turn : 0 })));
}

export default {
  name: { en: "Merge, split and turn PDF", es: "Unir, dividir y girar PDF" },
  about: {
    en: "Put several PDF files in one, take out, reorder or turn their pages, or split them, without an upload",
    es: "Junta varios PDF en uno, saca, reordena o gira sus páginas, o divídelos, sin subirlos a ningún sitio",
  },
  category: "images",
  fields: [
    {
      id: "files",
      type: "file",
      multiple: true,
      accept: "application/pdf,.pdf",
      label: { en: "PDF files (they stay on your device)", es: "Archivos PDF (no salen de tu dispositivo)" },
    },
    {
      id: "pages",
      type: "text",
      label: {
        en: "Pages, in the order you want, such as 1-3, 8, 5- (optional)",
        es: "Páginas, en el orden que quieras, como 1-3, 8, 5- (opcional)",
      },
    },
    {
      id: "result",
      type: "select",
      label: { en: "Result", es: "Resultado" },
      options: {
        one: { en: "One PDF", es: "Un PDF" },
        page: { en: "A PDF for each page", es: "Un PDF por página" },
        range: { en: "A PDF for each range, such as 1-3, 4-6", es: "Un PDF por rango, como 1-3, 4-6" },
      },
    },
    {
      id: "order",
      type: "select",
      when: ({ files }) => files?.length > 1,
      label: { en: "Order of the files", es: "Orden de los archivos" },
      options: {
        name: { en: "By name", es: "Por nombre" },
        date: { en: "By date, the oldest first", es: "Por fecha, el más antiguo primero" },
        given: { en: "As they were chosen", es: "Como se eligieron" },
      },
    },
    {
      id: "turn",
      type: "select",
      label: { en: "Turn", es: "Girar" },
      options: {
        0: { en: "No", es: "No" },
        90: { en: "To the right", es: "A la derecha" },
        270: { en: "To the left", es: "A la izquierda" },
        180: { en: "Upside down", es: "Boca abajo" },
      },
    },
    {
      id: "turned",
      type: "text",
      when: ({ turn }) => turn !== "0",
      label: { en: "Pages to turn (optional: all)", es: "Páginas que girar (opcional: todas)" },
    },
  ],

  async run(values, lang) {
    lastRun++;
    const thisRun = lastRun;
    const { order, turn, turned } = values;
    checkFiles(values.files);
    const files = sortFiles(values.files, order, lang);
    const documents = [];
    for (const file of files) documents.push(await open(file));
    const { all, lines } = numberPages(files, documents, lang);
    const documentsToMake = splitPages(values, all.length);
    documentsToMake.forEach(checkRepeated);
    const toTurn = new Set(turn === "0" ? [] : readRanges(turned, all.length).flat());

    const made = [];
    const losses = new Set();
    for (const pages of documentsToMake) {
      const { blob, losses: own } = await makeDocument(pages, all, toTurn, Number(turn));
      if (thisRun !== lastRun) throw new Error("Replaced by a newer run");
      made.push({ pages, blob });
      for (const loss of own) losses.add(loss);
    }

    const results = await makeParts(made, nameResult(files, lang), lang);
    const changes = {
      label: { en: "What changes", es: "Qué cambia" },
      value: Array.from(losses, (loss) => `- ${LOSSES[loss][lang]}`).join("\n"),
    };
    const numbers = { label: { en: "Numbers of the pages", es: "Números de las páginas" }, value: lines.join("\n") };
    return [...results, ...(losses.size ? [changes] : []), numbers];
  },
};
