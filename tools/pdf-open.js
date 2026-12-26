// Opens a PDF and lists its pages. https://pdfa.org/resource/iso-32000-2/
import { fail } from "./fail.js";
import { find, PdfFile, typeOf } from "./pdf-file.js";
import { followIndexes, searchObjects } from "./pdf-index.js";
import { Damaged, isName, Ref } from "./pdf-values.js";

const START = "%PDF-";
const FIRST_BYTES = 1024;

// The dictionary where everything starts.
export function findRoot(file) {
  const known = file.dict(file.trailer.get("Root"));
  if (known) return known;
  const id = [...file.places.keys()].findLast((id) => isName(typeOf(file.get(new Ref(id))), "Catalog"));
  if (id === undefined) throw new Damaged("There is no start");
  return file.get(new Ref(id));
}

function checkLock(file, name) {
  if (!file.trailer.has("Encrypt")) return;
  throw fail(
    `${name} is protected: it asks for a password, or limits what can be done with it. Save a copy without ` +
      "protection with the program that made it, or print it to PDF, and choose that one.",
    `${name} está protegido: pide una contraseña o limita lo que se puede hacer con él. Guarda una copia sin ` +
      "protección con el programa que lo creó, o imprímelo a PDF, y elige esa.",
  );
}

const PAGE_INHERITS = ["Resources", "MediaBox", "CropBox", "Rotate"];

// The pages in order, as { id, dict }, with what they take from the groups they are in.
function listPages(file) {
  const pages = [];
  const seen = new Set();
  const visit = (ref, inherited) => {
    const node = file.dict(ref);
    if (!node) file.isDamaged = true;
    if (!node || !(ref instanceof Ref) || seen.has(ref.id)) return;
    seen.add(ref.id);
    const own = PAGE_INHERITS.filter((name) => node.has(name)).map((name) => [name, node.get(name)]);
    const all = new Map([...inherited, ...own]);
    const kids = file.list(node.get("Kids"));
    if (kids && !isName(node.get("Type"), "Page")) for (const kid of kids) visit(kid, all);
    else if (!isName(node.get("Type"), "Pages")) pages.push({ id: ref.id, dict: new Map([...node, ...all]) });
  };
  visit(findRoot(file).get("Pages"), new Map());
  if (!pages.length) throw new Damaged("There are no pages");
  return pages;
}

async function openWith(findObjects, bytes, name) {
  const file = new PdfFile(bytes);
  const packs = await findObjects(file);
  checkLock(file, name);
  for (const id of packs) await file.openPack(id);
  file.pages = listPages(file);
  file.isStrict = false;
  return file;
}

// Returns the file with its `pages` in order. `name` is for the errors.
export async function openPdf(bytes, name) {
  if (find(bytes, START, 0, FIRST_BYTES) < 0) {
    throw fail(`${name} is not a PDF.`, `${name} no es un PDF.`);
  }
  for (const findObjects of [followIndexes, searchObjects]) {
    try {
      return await openWith(findObjects, bytes, name);
    } catch (error) {
      if (!(error instanceof Damaged)) throw error;
    }
  }
  throw damaged(name);
}

const damaged = (name) =>
  fail(
    `${name} is damaged or cut, and its pages cannot be read. Download it again, or open it and print it to PDF.`,
    `${name} está dañado o cortado, y no se pueden leer sus páginas. Descárgalo otra vez, o ábrelo e imprímelo a PDF.`,
  );
