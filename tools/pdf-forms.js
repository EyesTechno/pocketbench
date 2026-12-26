// The forms of the documents in one. Two fields with the same name would share what someone writes, so names change.
import { findRoot } from "./pdf-open.js";
import { Ref, Text } from "./pdf-values.js";

const UTF16 = "\xfe\xff";
const FONT_IN_USE = /\/([^\s/]+)(?=\s+[\d.]+\s+Tf)/g; // "/Helv 12 Tf 0 g"

const formOf = (file) => file.dict(findRoot(file).get("AcroForm")) ?? new Map();

// The first level of the fields. Some programs forget to list those that are on the pages.
function listFields(file, widgets) {
  const listed = file.list(formOf(file).get("Fields")) ?? [];
  const tops = Array.from(widgets, (id) => {
    const seen = new Set();
    let top = new Ref(id);
    for (let next = top; next instanceof Ref && !seen.has(next.id); next = file.dict(next)?.get("Parent")) {
      seen.add(next.id);
      top = next;
    }
    return top;
  });
  return [...listed, ...tops];
}

// Leaves the fields with something on one of the pages, whose fields are `widgets`. `isWhole` says that no page is
// missing: then the hidden ones stay too. Returns the first level.
export function keepFields(file, widgets, isWhole, onLoss) {
  const seen = new Set();
  const isKept = (ref) => {
    const field = file.dict(ref);
    if (!field || !(ref instanceof Ref) || seen.has(ref.id)) return false;
    seen.add(ref.id);
    if (file.dict(field.get("V"))?.has("ByteRange")) {
      file.change(ref, { V: undefined });
      onLoss("signatures");
    }
    const kids = file.list(field.get("Kids"));
    if (!kids?.length) return isWhole || widgets.has(ref.id);
    const kept = kids.filter(isKept);
    file.change(ref, { Kids: kept });
    return kept.length > 0;
  };
  if (formOf(file).has("XFA")) onLoss("xfa");
  // Each one only counts the first time.
  return listFields(file, widgets).filter(isKept);
}

function addToName(name, number) {
  const suffix = `_${number}`;
  return new Text(name.bytes + (name.bytes.startsWith(UTF16) ? suffix.replace(/./g, "\0$&") : suffix));
}

function renameFields(file, fields, used) {
  const ownNames = [];
  for (const ref of fields) {
    const name = file.get(file.dict(ref).get("T"));
    if (!(name instanceof Text)) continue;
    let own = name;
    for (let i = 2; used.has(own.bytes); i++) own = addToName(name, i);
    ownNames.push(own.bytes);
    file.change(ref, { T: own });
  }
  for (const name of ownNames) used.add(name);
}

// Gives another name to the fonts that some other form already calls the same.
function renameFonts(file, fields, fonts, used) {
  const names = new Map();
  for (const name of fonts.keys()) {
    let own = name;
    for (let i = 2; used.has(own); i++) own = `${name}_${i}`;
    names.set(name, own);
  }
  const visit = (ref) => {
    const field = file.dict(ref);
    const look = file.get(field?.get("DA"));
    if (look instanceof Text) {
      const renamed = look.bytes.replace(FONT_IN_USE, (whole, name) => `/${names.get(name) ?? name}`);
      file.change(ref, { DA: new Text(renamed) });
    }
    for (const kid of file.list(field?.get("Kids")) ?? []) visit(kid);
  };
  for (const ref of fields) visit(ref);
  return [...fonts].map(([name, font]) => [names.get(name), font]);
}

// What the form says for all its fields goes to each one, because the new form has another.
function shareDefaults(file, form, fields) {
  for (const name of ["DA", "Q"]) {
    if (!form.has(name)) continue;
    for (const ref of fields) {
      if (!file.dict(ref).has(name)) file.change(ref, { [name]: file.get(form.get(name)) });
    }
  }
}

// `parts` has { file, fields, copy } for each document.
export function joinForms(parts) {
  const used = new Set();
  const fonts = new Map();
  const resources = new Map();
  const all = [];
  const order = [];
  let mustDraw = false;
  for (const { file, fields, copy } of parts) {
    if (!fields.length) continue;
    const form = formOf(file);
    const own = file.dict(form.get("DR")) ?? new Map();
    shareDefaults(file, form, fields);
    renameFields(file, fields, used);
    const ownFonts = file.dict(own.get("Font")) ?? new Map();
    for (const [name, font] of renameFonts(file, fields, ownFonts, fonts)) fonts.set(name, copy(font));
    for (const [name, value] of own) if (!resources.has(name) && name !== "Font") resources.set(name, copy(value));
    all.push(...fields.map(copy));
    // The order in which the fields that depend on others are worked out.
    order.push(...(file.list(form.get("CO")) ?? []).map(copy).filter(Boolean));
    mustDraw ||= file.get(form.get("NeedAppearances")) === true;
  }
  if (!all.length) return undefined;
  if (fonts.size) resources.set("Font", fonts);
  const form = new Map([
    ["Fields", all],
    ["DR", resources],
  ]);
  if (order.length) form.set("CO", order);
  if (mustDraw) form.set("NeedAppearances", true);
  return form;
}
