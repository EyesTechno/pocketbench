// The places of a document that links and bookmarks go to, and the links of its pages.
import { findRoot } from "./pdf-open.js";
import { isName, Name, Ref, Text } from "./pdf-values.js";

const MOST_STEPS = 20;

// The pairs of a tree of names, which PDF uses for long lists: [name, value].
export function readNameTree(file, start) {
  const pairs = [];
  const seen = new Set();
  const visit = (ref) => {
    const node = file.dict(ref);
    if (!node || seen.has(node)) return;
    seen.add(node);
    const names = file.list(node.get("Names")) ?? [];
    for (let i = 0; i + 1 < names.length; i += 2) pairs.push([file.get(names[i])?.bytes ?? "", names[i + 1]]);
    for (const kid of file.list(node.get("Kids")) ?? []) visit(kid);
  };
  visit(start);
  return pairs;
}

const known = new WeakMap();

function readNamedPlaces(file) {
  if (known.has(file)) return known.get(file);
  const root = findRoot(file);
  const old = file.dict(root.get("Dests")) ?? [];
  const names = file.dict(root.get("Names"));
  known.set(file, new Map([...old, ...readNameTree(file, names?.get("Dests"))]));
  return known.get(file);
}

// Returns a function that gives the page and the place of a link as a list, whatever way it is written, or undefined if
// its page is not one of `kept`.
export function createFinder(file, kept) {
  return (place) => {
    let found = file.get(place);
    for (let i = 0; i < MOST_STEPS && !Array.isArray(found); i++) {
      if (found instanceof Text) found = file.get(readNamedPlaces(file).get(found.bytes));
      else if (found instanceof Name) found = file.get(readNamedPlaces(file).get(found.text));
      else if (found instanceof Map) found = file.get(found.get("D"));
      else return undefined;
    }
    if (!Array.isArray(found)) return undefined;
    // Some programs write the number of the page, from 0.
    const [page, ...rest] = found;
    const id = page instanceof Ref ? page.id : file.pages[page]?.id;
    return kept.has(id) ? [new Ref(id), ...rest] : undefined;
  };
}

// What a link or a bookmark goes to inside its own document, or undefined if it does something else.
export function targetOf(file, dict) {
  const action = file.dict(dict.get("A"));
  return dict.get("Dest") ?? (isName(file.get(action?.get("S")), "GoTo") ? action.get("D") : undefined);
}

// A document can say once where all its short addresses start. The new one does not, so its links get them whole.
function completeAddress(file, ref) {
  const base = file.get(file.dict(findRoot(file).get("URI"))?.get("Base"));
  const action = file.dict(file.dict(ref).get("A"));
  const address = file.get(action?.get("URI"));
  if (!(base instanceof Text && address instanceof Text) || URL.canParse(address.bytes)) return ref;
  if (!URL.canParse(address.bytes, base.bytes)) return ref;
  const whole = new Text(new URL(address.bytes, base.bytes).href);
  return file.change(ref, { A: new Map([...action, ["URI", whole]]) });
}

// The notes, links and fields of a page, without the links to pages that are not there any more.
export function keepLinks(file, page, findPlace, onLoss) {
  const annotations = file.list(page.get("Annots"));
  if (!annotations) return;
  const kept = annotations.flatMap((ref) => {
    const dict = file.dict(ref);
    if (!dict) return [];
    const target = isName(file.get(dict.get("Subtype")), "Link") ? targetOf(file, dict) : undefined;
    if (target === undefined) return [completeAddress(file, ref)];
    const place = findPlace(target);
    if (!place) onLoss("links");
    return place ? [file.change(ref, { A: undefined, Dest: place })] : [];
  });
  page.set("Annots", kept);
}
