import * as tools from "./tools/index.js";
import categories from "./tools/categories.js";
import { search as find } from "./tools/search.js";
import related from "./tools/related.js";

const TEXT = {
  en: { lead: "Small developer tools. Everything runs in this page: nothing you type leaves your browser.", search: "Find a tool", press: "(press /)", none: "No tool matches.", one: "1 tool", many: "tools", back: "All tools", copy: "Copy", copied: "Copied", blocked: "The browser did not let the page copy it. The text is selected: copy it with the keyboard or the menu.", failed: "The browser did not allow copying the image. Download it.", fresh: "New result copied", save: "Download", file: "Open a file", drop: "You can also drop or paste here, anywhere on the page.", working: "Working…", large: "That file is too large: the limit is 20 MB.", binary: "That file is not text.", example: "Use an example", again: "Generate and copy", result: "Result", language: "Language", categories: "Categories", related: "Related tools", favourite: "Favourite", favourites: "Favourites", missing: "That tool does not exist." },
  es: { lead: "Pequeñas herramientas para programar. Todo funciona en esta página: lo que escribes no sale de tu navegador.", search: "Buscar una herramienta", press: "(pulsa /)", none: "Ninguna herramienta coincide.", one: "1 herramienta", many: "herramientas", back: "Todas las herramientas", copy: "Copiar", copied: "Copiado", blocked: "El navegador no ha dejado que la página lo copie. El texto está seleccionado: cópialo con el teclado o el menú.", failed: "El navegador no ha permitido copiar la imagen. Descárgala.", fresh: "Nuevo resultado copiado", save: "Descargar", file: "Abrir un archivo", drop: "También puedes soltar o pegar aquí, en cualquier parte de la página.", working: "Calculando…", large: "El archivo es demasiado grande: el límite son 20 MB.", binary: "Ese archivo no es de texto.", example: "Usar un ejemplo", again: "Generar y copiar", result: "Resultado", language: "Idioma", categories: "Categorías", related: "Herramientas relacionadas", favourite: "Favorita", favourites: "Favoritas", missing: "Esa herramienta no existe." },
};
const stored = () => { try { return localStorage.getItem("pocketbench-lang"); } catch { return null; } };
let lang = [stored(), ...navigator.languages.map((l) => l.slice(0, 2))].find((l) => l in TEXT) || "en";
const readFavourites = () => { try { const list = JSON.parse(localStorage.getItem("pocketbench-favourites")); return Array.isArray(list) ? list : []; } catch { return null; } };
let favourites = readFavourites() || [];
// The options chosen in each generator, so that a favourite one is ready to use. Never a text that someone typed.
const OPTIONS = ["select", "number", "checkbox"];
const readOptions = () => { try { return Object(JSON.parse(localStorage.getItem("pocketbench-options"))); } catch { return {}; } };
function chosen(id) {
  const saved = tools[id].again && Object.hasOwn(readOptions(), id) ? Object(readOptions()[id]) : {};
  return Object.fromEntries(tools[id].fields.filter((f) => OPTIONS.includes(f.type) && Object.hasOwn(saved, f.id) && typeof saved[f.id] === (f.type === "checkbox" ? "boolean" : "string") && (!f.options || Object.hasOwn(f.options, saved[f.id]))).map((f) => [f.id, saved[f.id]]));
}
function remember(id, values) {
  const options = Object.fromEntries(tools[id].fields.filter((f) => OPTIONS.includes(f.type)).map((f) => [f.id, values[f.id]]));
  try { localStorage.setItem("pocketbench-options", JSON.stringify({ ...readOptions(), [id]: options })); } catch { /* blocked storage */ }
}
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

const partsOf = (result) => (typeof result === "string" ? [{ label: { en: TEXT.en.result, es: TEXT.es.result }, value: result }] : result);

// Copies a text, or the promise of one. Safari only allows it if it starts in the click itself, so nothing can be awaited before calling this.
async function write(text) {
  if (typeof text === "string") return navigator.clipboard.writeText(text);
  if (!window.ClipboardItem || !navigator.clipboard.write) return navigator.clipboard.writeText(await text);
  return navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((s) => new Blob([s], { type: "text/plain" })) })]);
}
// Runs a generator and copies its first result. `copied` says whether it could.
function generate(id, values) {
  const result = tools[id].run(values, lang), first = (r) => partsOf(r)[0].value;
  return { result, copied: write(result instanceof Promise ? result.then(first) : first(result)).then(() => true, () => false) };
}
const select = (pre) => getSelection().selectAllChildren(pre);

// A favourite generator works from the list, with the options of the last time.
function quick(id) {
  const t = TEXT[lang], tool = tools[id], status = el("p", { role: "status" }), out = el("div");
  const button = el("button", { type: "button", textContent: t.again, ariaLabel: `${t.again}: ${tool.name[lang]}` });
  let last = 0;
  button.onclick = async () => {
    const turn = ++last;
    status.textContent = "";
    try {
      const values = { ...Object.fromEntries(tool.fields.map((f) => [f.id, f.value ?? (f.type === "checkbox" ? false : f.options ? Object.keys(f.options)[0] : "")])), ...chosen(id) };
      const { result, copied } = generate(id, values), [{ label, value }] = partsOf(await result);
      if (turn !== last) return;
      const pre = el("pre", { tabIndex: 0, role: "group", ariaLabel: label[lang], textContent: value });
      out.replaceChildren(pre);
      const done = await copied;
      if (turn !== last) return;
      if (!done) select(pre);
      status.textContent = done ? t.fresh : t.blocked;
    } catch (e) { if (turn === last) { out.replaceChildren(); status.textContent = e.text?.[lang] || e.message; } }
  };
  return [button, status, out];
}

function home() {
  const t = TEXT[lang], list = el("div"), count = el("p", { id: "count", role: "status" });
  const search = el("input", { type: "search", placeholder: matchMedia("(any-hover: hover)").matches ? `${t.search} ${t.press}` : t.search, ariaLabel: t.search });
  const draw = () => {
    const found = find(tools, search.value, lang).map((id) => [id, tools[id]]);
    count.textContent = !found.length ? t.none : !search.value.trim() ? "" : found.length === 1 ? t.one : `${found.length} ${t.many}`;
    const starred = found.filter(([id]) => favourites.includes(id));
    const links = (group) => el("ul", {}, ...group.map(([id, tool]) => el("li", {}, el("a", { href: `#${id}` }, el("strong", { textContent: tool.name[lang] }), el("span", { textContent: tool.about[lang] })), ...(group === starred && tool.again ? quick(id) : []))));
    // Search results come in one list; without a search, by category.
    const groups = search.value.trim() ? [] : Object.entries(categories).map(([key, name]) => [name[lang], found.filter(([, tool]) => (tool.category || "other") === key)]).filter(([, group]) => group.length);
    if (groups.length && starred.length) groups.unshift([t.favourites, starred]);
    const titles = groups.map(([name]) => el("h2", { textContent: name, tabIndex: -1 }));
    // The list is several screens long on a phone.
    const jumps = titles.map((title) => el("button", { type: "button", textContent: title.textContent, onclick: () => { title.focus({ preventScroll: true }); title.scrollIntoView(); } }));
    list.replaceChildren(...(groups.length ? [el("nav", { className: "jumps", ariaLabel: t.categories }, ...jumps), ...groups.flatMap(([, group], i) => [titles[i], links(group)])] : [links(found)]));
  };
  search.oninput = draw; draw();
  // Enter opens the first result.
  search.onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing && search.value.trim()) list.querySelector("a")?.click(); };
  document.title = "Pocketbench";
  search.setAttribute("aria-keyshortcuts", "/ Control+K Meta+K");
  $("view").replaceChildren(el("h1", { textContent: "Pocketbench" }), el("p", { textContent: t.lead }), search, count, list);
}

function download(name, content) {
  const link = el("a", { href: URL.createObjectURL(new Blob([content])), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

// Splits a text where `mark` changes its answer: "ins", "del" or nothing for each line.
function marked(text, mark) {
  const lines = text.split(/(?<=\n)/), parts = [];
  if (lines.length > 20000) return [text];
  lines.forEach((line, i) => { const tag = mark(line, i) || ""; if (parts.at(-1)?.tag === tag) parts.at(-1).text += line; else parts.push({ tag, text: line }); });
  return parts.map(({ tag, text: s }) => (tag ? el(tag, { textContent: s }) : s));
}

// A text field turns the line breaks of Windows (CRLF) into LF. Where each byte counts, the text of a file is kept as it was until someone edits it.
function fill(input, field, text) {
  input.value = text;
  input.source = field.exact ? text : undefined;
}

function control(field, update) {
  const input = el(field.type === "textarea" ? "textarea" : field.type === "select" ? "select" : "input", { id: `field-${field.id}` });
  if (field.type === "textarea") { input.rows = 7; input.spellcheck = false; }
  else if (field.type === "select") for (const [value, label] of Object.entries(field.options)) input.append(el("option", { value, textContent: label[lang] }));
  else { input.type = field.type; input.autocomplete = "off"; for (const k of ["min", "max", "step", "accept", "multiple"]) if (k in field) input[k] = field[k]; }
  if (field.type === "checkbox") input.checked = !!field.value;
  else if (field.type === "file") { if (field.value) { const list = new DataTransfer(); for (const file of [field.value].flat()) list.items.add(file); input.files = list.files; } }
  else if (field.value !== undefined) fill(input, field, field.value);
  input.setAttribute("aria-describedby", "status");
  input.oninput = () => { input.source = undefined; update(); };
  return input;
}

function open(id, kept = {}) {
  const tool = tools[id];
  kept = { ...chosen(id), ...kept };
  const t = TEXT[lang], out = el("div", { id: "result" }), status = el("p", { id: "status" });
  status.setAttribute("role", "status");
  const inputs = {};
  const read = () => Object.fromEntries(tool.fields.map((f) => [f.id, f.type === "checkbox" ? inputs[f.id].checked : f.type === "file" ? (f.multiple ? (inputs[f.id].files.length ? [...inputs[f.id].files] : null) : inputs[f.id].files[0] || null) : inputs[f.id].source ?? inputs[f.id].value]));
  const texts = tool.fields.filter((f) => "example" in f);
  // With none of these there is nothing to work on yet.
  const needed = tool.fields.filter((f) => f.type === "file" || "example" in f);
  let last = 0, shown = [], changed = false;
  // A live tool runs again each second and only its texts change: the buttons keep the focus and nothing is announced.
  async function tick(turn) {
    if (turn !== last || !out.isConnected) return;
    try {
      const parts = await tool.run(read(), lang);
      if (turn !== last) return;
      if (typeof parts === "string" || parts.length !== shown.length) return update();
      parts.forEach(({ value }, i) => { if (shown[i].value !== value) { shown[i].value = value; shown[i].pre.textContent = value; } });
      setTimeout(tick, 1000 - (Date.now() % 1000), turn);
    } catch { if (turn === last) update(); }
  }
  async function update(copy = false) {
    const turn = ++last;
    const values = read();
    // A field can depend on what the others say.
    for (const f of tool.fields) if (f.when) inputs[f.id].parentNode.hidden = !f.when(values);
    if (needed.length && needed.every((f) => !values[f.id] || f.when?.(values) === false)) { out.replaceChildren(); status.textContent = ""; return; }
    const slow = setTimeout(() => { if (turn === last) { out.replaceChildren(); status.textContent = t.working; } }, 400);
    try {
      const made = copy ? generate(id, values) : { result: tool.run(values, lang) };
      const parts = partsOf(await made.result);
      clearTimeout(slow);
      if (turn !== last) return;
      if (tool.again && changed) remember(id, values);
      const name = typeof tool.file === "function" ? tool.file(values) : tool.file;
      status.textContent = "";
      shown = [];
      out.replaceChildren(...parts.map(({ label, value, show, blob, preview, mark, file = name }) => {
        const pre = el("pre", { tabIndex: 0, role: "group", ariaLabel: label[lang] }, ...(mark ? marked(value, mark) : [show ?? value])), now = { value, pre };
        shown.push(now);
        const copy = el("button", { type: "button", textContent: t.copy, ariaLabel: `${t.copy}: ${label[lang]}` });
        copy.onclick = async () => { try { await write(now.value); status.textContent = t.copied; } catch { if (show) pre.textContent = now.value; select(pre); status.textContent = t.blocked; } };
        const buttons = [copy];
        if (blob?.type === "image/png" && window.ClipboardItem) copy.onclick = async () => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); status.textContent = t.copied; } catch { status.textContent = t.failed; } };
        // The name of an image is no use to copy.
        else if (blob?.type.startsWith("image/")) buttons.pop();
        // A short result is quicker to copy.
        if (file || blob || value.length > 200 || value.includes("\n")) buttons.unshift(el("button", { type: "button", textContent: t.save, ariaLabel: `${t.save}: ${label[lang]}`, onclick: () => download(file || `${id}.txt`, blob || now.value) }));
        return el("section", {}, el("header", {}, el("h2", { textContent: label[lang] }), ...buttons), ...(preview ? [preview()] : []), pre);
      }));
      if (made.copied) {
        const done = await made.copied;
        if (turn !== last) return;
        if (!done) select(shown[0].pre);
        // The name of what was copied, without its explanation.
        status.textContent = !done ? t.blocked : parts.length > 1 ? `${t.fresh}: ${parts[0].label[lang].split(":")[0]}` : t.fresh;
      }
      if (tool.live?.(values)) setTimeout(tick, 1000 - (Date.now() % 1000), turn);
    } catch (e) {
      if (turn !== last) return;
      if (!e.text) console.error(e);
      out.replaceChildren(); status.textContent = e.text?.[lang] || e.message;
    } finally { clearTimeout(slow); }
  }
  const files = tool.fields.find((f) => f.type === "file");
  receive = files && ((list) => { inputs[files.id].files = list; changed = true; update(); });
  // A text that someone typed has only one result, so a new one starts without it.
  const renew = () => { for (const f of tool.fields) if (f.type === "text") inputs[f.id].value = ""; update(true); };
  const form = el("form", { onsubmit: (e) => { e.preventDefault(); if (tool.again) renew(); } }, ...tool.fields.map((f) => {
    inputs[f.id] = control(f.id in kept ? { ...f, value: kept[f.id] } : f, () => { changed = true; update(); });
    const label = el("label", { htmlFor: `field-${f.id}`, textContent: f.label[lang] });
    if (f.type === "file") return el("p", { className: f.type }, label, inputs[f.id], ...(matchMedia("(any-hover: hover)").matches ? [el("small", { textContent: t.drop })] : []));
    if (f.type !== "textarea") return el("p", { className: f.type }, label, inputs[f.id]);
    const load = async (file) => {
      if (!file) return;
      const turn = ++last;
      try {
        if (file.size > 2e7) throw t.large;
        const bytes = await file.arrayBuffer();
        if (turn !== last) return;
        let text;
        try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: !!f.exact }).decode(bytes); } catch { throw t.binary; }
        if (text.includes("\0")) throw t.binary;
        fill(inputs[f.id], f, text); update();
      } catch (e) { status.textContent = typeof e === "string" ? e : e.message; }
    };
    const picker = el("input", { type: "file", hidden: true, onchange: () => { load(picker.files[0]); picker.value = ""; } });
    inputs[f.id].ondrop = (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); load(e.dataTransfer.files[0]); } };
    return el("p", { className: f.type }, el("span", {}, label, el("button", { type: "button", textContent: t.file, ariaLabel: `${t.file}: ${f.label[lang]}`, onclick: () => picker.click() })), picker, inputs[f.id]);
  }));
  if (texts.length) form.append(el("button", { type: "button", textContent: t.example, onclick: () => { for (const f of texts) fill(inputs[f.id], f, f.example); update(); } }));
  const star = el("button", { type: "button", className: "star", textContent: t.favourite, ariaPressed: String(favourites.includes(id)) });
  star.onclick = () => {
    // Read again, in case another tab has changed them. With blocked storage they last until the page closes.
    const on = star.ariaPressed !== "true";
    favourites = (readFavourites() || favourites).filter((f) => f !== id);
    if (on) favourites.push(id);
    star.ariaPressed = String(on);
    try { localStorage.setItem("pocketbench-favourites", JSON.stringify(favourites)); } catch { /* blocked storage */ }
  };
  // Enter in a field does the same as this button. Opening the page or changing an option makes a new result without copying it.
  if (tool.again) form.append(el("button", { type: "submit", className: "main", textContent: t.again }));
  const others = [...new Set(related.filter((group) => group.includes(id)).flat())].filter((other) => other !== id);
  const links = others.length ? [el("nav", { className: "related", ariaLabel: t.related }, el("h2", { textContent: t.related }), ...others.map((other) => el("a", { href: `#${other}`, textContent: tools[other].name[lang] })))] : [];
  document.title = `${tool.name[lang]} | Pocketbench`;
  $("view").replaceChildren(el("div", { className: "top" }, el("a", { href: "#", className: "back", textContent: t.back }), star), el("h1", { textContent: tool.name[lang] }), el("p", { textContent: tool.about[lang] }), form, status, out, ...links);
  update();
  return read;
}

let receive; // Takes the files dropped or pasted on the page, if the tool on screen wants one.
let read = null; // The values of the tool on screen.
function route(kept) {
  document.documentElement.lang = lang;
  $("lang").setAttribute("aria-label", TEXT[lang].language);
  const id = location.hash.slice(1);
  if (Object.hasOwn(tools, id)) read = open(id, kept);
  else { read = receive = null; home(); if (id) $("view").prepend(el("p", { textContent: TEXT[lang].missing })); }
}
$("lang").value = lang;
$("lang").onchange = () => { lang = $("lang").value; try { localStorage.setItem("pocketbench-lang", lang); } catch { /* blocked storage */ } route(read?.()); };
addEventListener("hashchange", () => {
  route(); scrollTo(0, 0);
  // Screen readers announce the new page, and Tab continues from its top.
  const title = document.querySelector("h1");
  title.tabIndex = -1; title.focus({ preventScroll: true });
});
// A file dropped outside a text field must not replace the page.
for (const type of ["dragover", "drop"]) addEventListener(type, (e) => {
  if (!e.dataTransfer?.types.includes("Files")) return;
  const taken = e.defaultPrevented;
  e.preventDefault();
  if (type === "drop" && !taken && e.dataTransfer.files.length) receive?.(e.dataTransfer.files);
});
// Some programs copy a picture of the text along with it: a text field gets the text.
addEventListener("paste", (e) => {
  const { files, types } = e.clipboardData;
  if (!receive || !files.length || (types.includes("text/plain") && e.target.closest?.("textarea, input:not([type=file])"))) return;
  e.preventDefault();
  receive(files);
});
// "/" or Ctrl+K (Command+K on a Mac) goes to the search, from any tool.
addEventListener("keydown", (e) => {
  const slash = e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest("input:not([type=checkbox]), textarea, select");
  if (!slash && !(e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey)) return;
  e.preventDefault();
  if (location.hash) { history.pushState(null, "", location.pathname); route(); scrollTo(0, 0); }
  document.querySelector("input[type=search]").select();
});
route();
// Without it the page still works, but only online.
navigator.serviceWorker?.register("sw.js").catch(() => {});
