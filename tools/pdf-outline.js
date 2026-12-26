// The bookmarks of the documents, one list after another.
import { findRoot } from "./pdf-open.js";
import { targetOf } from "./pdf-links.js";

const LOOK = ["C", "F"]; // Color, and bold or italic.

// Returns a tree of { values, isOpen, items } with the bookmarks that still go somewhere, or have one inside that does.
export function readOutline(file, findPlace, copy) {
  const seen = new Set();
  const readItems = (parent) => {
    const items = [];
    let next = parent?.get("First");
    for (let item = file.dict(next); item && !seen.has(item); item = file.dict(next)) {
      seen.add(item);
      next = item.get("Next");
      const inside = readItems(item);
      const target = targetOf(file, item);
      const place = target === undefined ? undefined : findPlace(target);
      const action = target === undefined ? item.get("A") : undefined;
      if (!place && !action && !inside.length) continue;
      const values = [
        ["Title", item.get("Title")],
        ["Dest", place],
        ["A", action],
        ...LOOK.map((name) => [name, item.get(name)]),
      ];
      const written = values.filter(([, value]) => value !== undefined).map(([name, value]) => [name, copy(value)]);
      items.push({ values: written, isOpen: file.get(item.get("Count")) > 0, items: inside });
    }
    return items;
  };
  return readItems(file.dict(findRoot(file).get("Outlines")));
}

const countVisible = (items) => items.reduce((sum, item) => sum + 1 + (item.isOpen ? countVisible(item.items) : 0), 0);

function writeItems(objects, items, parent) {
  const refs = items.map(() => objects.reserve());
  items.forEach(({ values, isOpen, items: inside }, i) => {
    const dict = new Map([...values, ["Parent", parent], ["Prev", refs[i - 1]], ["Next", refs[i + 1]]]);
    if (inside.length) {
      const [first, last] = writeItems(objects, inside, refs[i]);
      const count = countVisible(inside);
      for (const pair of [
        ["First", first],
        ["Last", last],
        ["Count", isOpen ? count : -count],
      ])
        dict.set(...pair);
    }
    objects.set(refs[i], dict);
  });
  return [refs[0], refs.at(-1)];
}

export function writeOutline(objects, items) {
  if (!items.length) return undefined;
  const ref = objects.reserve();
  const [first, last] = writeItems(objects, items, ref);
  objects.set(
    ref,
    new Map([
      ["First", first],
      ["Last", last],
      ["Count", countVisible(items)],
    ]),
  );
  return ref;
}
