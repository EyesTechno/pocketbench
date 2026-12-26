// Makes a PDF with some pages of others. Fonts, pictures and texts go as they are, without opening them.
import { joinForms, keepFields } from "./pdf-forms.js";
import { joinLayers } from "./pdf-layers.js";
import { createFinder, keepLinks, readNameTree } from "./pdf-links.js";
import { findRoot } from "./pdf-open.js";
import { readOutline, writeOutline } from "./pdf-outline.js";
import { isName, Name, Ref, Stream, Text } from "./pdf-values.js";
import { Objects, writePdf } from "./pdf-write.js";

// What a document says of itself, which only makes sense if it is the only one.
const OF_ONE_DOCUMENT = [
  "Lang",
  "ViewerPreferences",
  "PageLayout",
  "PageMode",
  "Metadata",
  "OutputIntents",
  "Extensions",
];
// What needs all its pages: the tags for screen readers, the scripts and the names of its places.
const OF_ALL_PAGES = ["StructTreeRoot", "MarkInfo", "Names", "Dests", "OpenAction", "AA", "AF"];
const TAGS_OF_PAGE = ["StructParents", "Tabs"];

const VERSION = "1.7";
const NEW_VERSION = "2.0";

// Returns a function that copies values of a file with the objects they point at. `pages` says the new place of each
// page, or null for the ones that are left out, so that nothing of them comes along.
function createCopier(file, objects, pages) {
  const copied = new Map(pages);
  const pending = [];

  const copyRef = ({ id }) => {
    if (copied.has(id)) return copied.get(id);
    const value = file.get(new Ref(id));
    const isPartOfTree = value instanceof Map && ["Pages", "Catalog"].some((type) => isName(value.get("Type"), type));
    const ref = value === null || isPartOfTree ? null : objects.reserve();
    copied.set(id, ref);
    if (ref) pending.push([ref, value]);
    return ref;
  };
  const copyValue = (value) => {
    if (value instanceof Ref) return copyRef(value);
    if (Array.isArray(value)) return value.map(copyValue);
    if (value instanceof Map) return new Map(Array.from(value, ([name, inside]) => [name, copyValue(inside)]));
    if (!(value instanceof Stream)) return value;
    const dict = new Map(value.dict);
    dict.delete("Length");
    return new Stream(copyValue(dict), value.bytes);
  };
  // One by one, because a chain of objects can be very long.
  return (value) => {
    const copy = copyValue(value);
    while (pending.length) {
      const [ref, next] = pending.pop();
      objects.set(ref, copyValue(next));
    }
    return copy;
  };
}

function turnPage(file, page, turn) {
  const now = Number(file.get(page.get("Rotate"))) || 0;
  page.set("Rotate", (((now + turn) % 360) + 360) % 360);
}

const isInOrder = (indexes) => indexes.every((index, i) => index === i);

// Gets ready the pages of one document. `chosen` has { index, turn } for each one, and `isAlone` says that there are no
// other documents.
function prepare(file, chosen, objects, isAlone, onLoss) {
  file.forgetChanges();
  const all = file.pages;
  const pages = chosen.map(({ index, turn }) => {
    const { id, dict } = all[index];
    return { id, dict: new Map(dict), turn, ref: objects.reserve() };
  });
  const places = new Map(all.map(({ id }) => [id, null]));
  for (const { id, ref } of pages) places.set(id, ref);
  const isWhole = pages.length === all.length;

  const kept = new Set(pages.map(({ id }) => id));
  const findPlace = createFinder(file, kept);
  const widgets = new Set();
  const isWidget = (ref) => ref instanceof Ref && isName(file.get(file.dict(ref)?.get("Subtype")), "Widget");
  for (const { dict, turn } of pages) {
    dict.delete("Parent");
    dict.delete("B"); // The next part of an article, which can be on another page.
    if (!isAlone || !isWhole) for (const name of TAGS_OF_PAGE) dict.delete(name);
    if (turn) turnPage(file, dict, turn);
    keepLinks(file, dict, findPlace, onLoss);
    for (const ref of file.list(dict.get("Annots")) ?? []) if (isWidget(ref)) widgets.add(ref.id);
  }
  const fields = keepFields(file, widgets, isWhole, onLoss);
  const isSameOrder = isWhole && isInOrder(chosen.map(({ index }) => index));
  return { file, pages, fields, findPlace, isWhole, isSameOrder, copy: createCopier(file, objects, places) };
}

// Files that go with the document. They stay if all its pages do.
function joinAttachments(parts, onLoss) {
  const attached = new Map();
  for (const { file, copy, isWhole } of parts) {
    const names = file.dict(findRoot(file).get("Names"));
    for (const [name, value] of readNameTree(file, names?.get("EmbeddedFiles"))) {
      if (!isWhole) {
        onLoss("attachments");
        break;
      }
      let own = name;
      for (let i = 2; attached.has(own); i++) own = `${name}_${i}`;
      attached.set(own, copy(value));
    }
  }
  if (!attached.size) return undefined;
  const sorted = [...attached].sort(([a], [b]) => (a < b ? -1 : 1));
  return new Map([["EmbeddedFiles", new Map([["Names", sorted.flatMap(([name, value]) => [new Text(name), value])]])]]);
}

// What does not go to the new document, although its pages do.
function findLosses({ file }, onLoss) {
  const root = findRoot(file);
  if (root.has("StructTreeRoot")) onLoss("tags");
  const hasScripts = file.dict(root.get("Names"))?.has("JavaScript") || root.has("AA") || root.has("OpenAction");
  if (hasScripts) onLoss("start");
}

function writeRoot(parts, objects, pageTree, onLoss) {
  // First of all, because the fields change their names before anything is copied.
  const form = joinForms(parts);
  const root = new Map([
    ["Type", new Name("Catalog")],
    ["Pages", pageTree],
    ["AcroForm", form],
  ]);
  const [first] = parts;
  const isAlone = parts.length === 1;
  const isComplete = isAlone && first.isWhole;
  const take = (names) => {
    const source = findRoot(first.file);
    for (const name of names) if (source.has(name)) root.set(name, first.copy(source.get(name)));
  };
  if (isAlone) take(OF_ONE_DOCUMENT);
  if (isComplete) take(OF_ALL_PAGES);
  else {
    root.set("Names", joinAttachments(parts, onLoss));
    for (const part of parts) findLosses(part, onLoss);
  }
  // The numbers that the pages have on them, such as i, ii, iii.
  if (isComplete && first.isSameOrder) take(["PageLabels"]);
  root.set("OCProperties", joinLayers(parts));
  const outline = parts.flatMap(({ file, findPlace, copy }) => readOutline(file, findPlace, copy));
  root.set("Outlines", writeOutline(objects, outline));
  return objects.add(root);
}

const isNew = ({ file }) => String.fromCharCode(...file.bytes.subarray(0, 1024)).includes(`%PDF-${NEW_VERSION}`);

// `chosen` has { file, index, turn } for each page of the new document, in order: the file that openPdf() gives, the
// number of the page in it, from 0, and the degrees to turn it. No page can be twice. Returns the PDF and the names of
// what it loses.
export async function joinPages(chosen) {
  const losses = new Set();
  const onLoss = (name) => losses.add(name);
  const objects = new Objects();
  const pageTree = objects.reserve();
  const files = [...new Set(chosen.map(({ file }) => file))];
  const parts = files.map((file) => {
    const own = chosen.filter((page) => page.file === file);
    return prepare(file, own, objects, files.length === 1, onLoss);
  });

  const root = writeRoot(parts, objects, pageTree, onLoss);
  for (const { pages, copy } of parts) {
    for (const { dict, ref } of pages) objects.set(ref, new Map([...copy(dict), ["Parent", pageTree]]));
  }
  const refs = new Map(parts.map(({ file, pages }) => [file, pages.map(({ ref }) => ref).values()]));
  const kids = chosen.map(({ file }) => refs.get(file).next().value);
  objects.set(
    pageTree,
    new Map([
      ["Type", new Name("Pages")],
      ["Kids", kids],
      ["Count", kids.length],
    ]),
  );

  const start = [["Root", root]];
  const info = parts[0].file.trailer.get("Info");
  if (parts.length === 1 && info) start.push(["Info", parts[0].copy(info)]);
  const blob = await writePdf(objects, start, parts.some(isNew) ? NEW_VERSION : VERSION);
  if (files.some(({ isDamaged }) => isDamaged)) onLoss("damage");
  return { blob, losses: [...losses] };
}
