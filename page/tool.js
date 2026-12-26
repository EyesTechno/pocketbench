// Draws a tool from its definition: what goes in, its options, the result and the help beside them.
import * as tools from "../tools/index.js";
import help from "../tools/help.js";
import { $, button, canHover, el, favourites, iconButton, language, mac, name, paint, setFavourite, setSize, size, t } from "./base.js";
import { drop, kept } from "./bench.js";
import { relatedTo } from "./finder.js";
import { pasteButtons } from "./paste.js";
import { chosen, generate, partsOf, remember, select, write } from "./run.js";

function download(file, content) {
  const link = el("a", { href: URL.createObjectURL(new Blob([content])), download: file });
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
  input.replaced?.();
}

function control(field, update) {
  const input = el(field.type === "textarea" ? "textarea" : field.type === "select" ? "select" : "input", { id: `field-${field.id}` });
  if (field.type === "textarea") { input.rows = 6; input.spellcheck = false; }
  else if (field.type === "select") for (const [value, label] of Object.entries(field.options)) input.append(el("option", { value, textContent: label[language()] }));
  else { input.type = field.type; input.autocomplete = "off"; for (const k of ["min", "max", "step", "accept", "multiple"]) if (k in field) input[k] = field[k]; }
  if (field.type === "checkbox") input.checked = !!field.value;
  else if (field.type === "file") { if (field.value) { const list = new DataTransfer(); for (const file of [field.value].flat()) list.items.add(file); input.files = list.files; } }
  else if (field.value !== undefined) fill(input, field, field.value);
  input.setAttribute("aria-describedby", "status");
  input.oninput = () => { input.source = undefined; update(); };
  return input;
}

// The bar between the panels: the pointer or the arrows move it, and a double click puts it back.
function splitter(work, shape) {
  const start = { form: 36, compare: 50 }[shape] || 50, key = `split-${shape}`;
  const bar = el("div", { className: "bar", role: "separator", tabIndex: 0, ariaLabel: t("resize"), ariaValueMin: "20", ariaValueMax: "80", title: t("resize") });
  const down = () => shape === "compare" || getComputedStyle(work).getPropertyValue("--stacked") === "1";
  const move = (to, save = true) => {
    const share = Math.round(Math.min(80, Math.max(20, Number(to) || start)));
    work.style.setProperty("--share", share); bar.ariaValueNow = String(share);
    if (save) setSize(key, share);
  };
  move(size(key), false);
  bar.setAttribute("aria-orientation", down() ? "horizontal" : "vertical");
  bar.onpointerdown = (e) => { e.preventDefault(); bar.setPointerCapture(e.pointerId); bar.focus(); };
  bar.onpointermove = (e) => { if (!bar.hasPointerCapture(e.pointerId)) return; const r = work.getBoundingClientRect(); move(down() ? (100 * (e.clientY - r.top)) / r.height : (100 * (e.clientX - r.left)) / r.width); };
  bar.ondblclick = () => move(start);
  bar.onkeydown = (e) => {
    const step = { ArrowLeft: -2, ArrowUp: -2, ArrowRight: 2, ArrowDown: 2, Home: -100, End: 100 }[e.key];
    if (!step) return;
    e.preventDefault(); move(Math.max(20, Number(bar.ariaValueNow) + step));
  };
  return bar;
}

// The name of the tool, with the buttons for its favourite and the help.
export function heading(id, changed) {
  const star = iconButton("star", t("favourite"), () => {
    const isFavourite = star.ariaPressed !== "true";
    setFavourite(id, isFavourite);
    star.ariaPressed = String(isFavourite);
    changed();
  });
  star.classList.add("star");
  star.ariaPressed = String(favourites().includes(id));

  const isHelpOpen = () => size("aside") ?? matchMedia("(min-width: 1280px)").matches;
  const helper = iconButton("help", "", () => {
    setSize("aside", !isHelpOpen());
    showHelp();
  }, { id: "toggle-aside" });
  helper.setAttribute("aria-controls", "aside");
  function showHelp() {
    const isOpen = isHelpOpen();
    const label = t(isOpen ? "hideAside" : "showAside");
    document.documentElement.dataset.aside = isOpen ? "open" : "closed";
    helper.ariaExpanded = String(isOpen);
    helper.ariaLabel = label;
    helper.title = label;
  }
  showHelp();

  const about = el("p", { textContent: tools[id].about[language()] });
  return el("header", {}, star, el("h1", { textContent: name(id) }), about, helper);
}

export function drawAside(id, use) {
  const notes = help[id], others = relatedTo(id), key = (text, keys) => el("li", {}, el("span", { textContent: text }), el("kbd", { textContent: keys }));
  const command = mac ? "⌘ " : "Ctrl ";
  const part = (title, ...kids) => el("section", {}, el("h2", { textContent: title }), ...kids);
  $("aside").ariaLabel = t("aside");
  $("aside").replaceChildren(
    ...(notes?.text ? [part(t("about"), el("p", { textContent: notes.text[language()] }))] : []),
    ...(notes?.examples ? [part(t("examples"), el("ul", {}, ...notes.examples.map((example) => el("li", {}, button(example.name[language()], () => use(example.values))))))] : []),
    ...(others.length ? [el("nav", { ariaLabel: t("related") }, el("h2", { textContent: t("related") }), el("ul", {}, ...others.map((other) => el("li", {}, el("a", { href: `#${other}`, textContent: name(other), title: tools[other].about[language()] })))))] : []),
    ...(canHover.matches ? [part(t("keys"), el("ul", { className: "keys" }, key(t("keyFind"), `${command}K`), key(t("keyBack"), `${command}K ↵`), ...(tools[id].page ? [] : [key(t(tools[id].again ? "again" : "keyCopy"), `${command}↵`)]), key(t("keySide"), `${command}B`)))] : []));
}

// Returns what the rest of the page can do with the tool on screen.
export function drawTool(id, { replaced, send, restore, changed }) {
  const tool = tools[id], before = { ...chosen(id), ...kept(id) };
  const out = el("div", { id: "result" }), status = el("p", { id: "status" }), title = el("h2", { textContent: t("result") }), tray = el("div", { className: "buttons" });
  status.setAttribute("role", "status");
  const inputs = {};
  const read = () => Object.fromEntries(tool.fields.map((f) => [f.id, f.type === "checkbox" ? inputs[f.id].checked : f.type === "file" ? (f.multiple ? (inputs[f.id].files.length ? [...inputs[f.id].files] : null) : inputs[f.id].files[0] || null) : inputs[f.id].source ?? inputs[f.id].value]));
  const texts = tool.fields.filter((f) => "example" in f);
  // With none of these there is nothing to work on yet.
  const needed = tool.fields.filter((f) => f.type === "file" || "example" in f);
  let last = 0, shown = [], edited = false;
  const say = (text, wrong = false) => { status.textContent = text; status.classList.toggle("wrong", wrong); };
  const empty = (...kids) => { shown = []; title.textContent = t("result"); tray.replaceChildren(); out.replaceChildren(...kids); };

  async function copy({ value, pre, blob }) {
    try {
      if (blob) await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); else await write(value);
      say(t("copied"));
    } catch { if (blob) return say(t("failed"), true); pre.textContent = value; select(pre); say(t("blocked"), true); }
  }
  function draw({ label, value, show, blob, preview, mark, file }, alone) {
    const text = label[language()], pre = el("pre", { tabIndex: 0, role: "group", ariaLabel: text }, ...(mark ? marked(value, mark) : [show ?? value])), now = { value, pre, blob };
    shown.push(now);
    // What someone does in a preview can change the result.
    const change = (text) => { now.value = pre.textContent = text; };
    // The name of an image is no use to copy, but the image is. Nor is the list of what a PDF or a ZIP has inside.
    now.copies = !blob || !/^(image\/|application\/(pdf|zip)$)/.test(blob.type) || (blob.type === "image/png" && !!window.ClipboardItem);
    if (blob && blob.type !== "image/png") now.blob = null;
    const buttons = [...(blob ? [] : [iconButton("send", `${t("send")}: ${text}`, () => send(now.value))]), ...(now.copies ? [button(t("copy"), () => copy(now), { ariaLabel: `${t("copy")}: ${text}` })] : [])];
    // A short result is quicker to copy.
    if (file || blob || value.length > 200 || value.includes("\n")) buttons.unshift(iconButton("save", `${t("save")}: ${text}`, () => download(file || `${id}.txt`, blob || now.value)));
    if (alone) { title.textContent = text; tray.replaceChildren(...buttons); return el("section", { className: "block" }, ...(preview ? [preview(change)] : []), pre); }
    tray.replaceChildren(); title.textContent = t("result");
    const short = !preview && !mark && !blob && value.length <= 200 && !value.includes("\n");
    return el("section", { className: short ? "row" : "block" }, el("header", {}, el("h3", { textContent: text }), el("div", { className: "buttons" }, ...buttons)), ...(preview ? [preview(change)] : []), pre);
  }
  // A live tool runs again each second and only its texts change: the buttons keep the focus and nothing is announced.
  async function tick(turn) {
    if (turn !== last || !out.isConnected) return;
    try {
      const parts = await tool.run(read(), language());
      if (turn !== last) return;
      if (typeof parts === "string" || parts.length !== shown.length) return update();
      parts.forEach(({ value }, i) => { if (shown[i].value !== value) { shown[i].value = value; shown[i].pre.textContent = value; } });
      setTimeout(tick, 1000 - (Date.now() % 1000), turn);
    } catch { if (turn === last) update(); }
  }
  // `pressed` says what someone pressed: "copy" to make a result and copy it, or "make" to only make it.
  async function update(pressed) {
    const turn = ++last, values = read();
    // A field can depend on what the others say.
    for (const f of tool.fields) if (f.when) inputs[f.id].closest(".field").hidden = !f.when(values);
    const asked = needed.filter((f) => !f.when || f.when(values));
    sample.hidden = !texts.some((f) => asked.includes(f));
    if (asked.length && asked.every((f) => !values[f.id])) { empty(el("p", { className: "hint", textContent: t(needed[0].type === "file" ? "waitingFile" : "waiting") })); say(""); return; }
    const slow = setTimeout(() => { if (turn === last) { empty(); say(t("working")); } }, 400);
    try {
      const made = pressed === "copy" ? generate(id, values) : { result: tool.run(values, language()) };
      const parts = partsOf(await made.result);
      clearTimeout(slow);
      if (turn !== last) return;
      if (tool.again && edited) remember(id, values);
      const file = typeof tool.file === "function" ? tool.file(values) : tool.file;
      say(""); shown = [];
      out.replaceChildren(...parts.map((part) => draw({ file, ...part }, parts.length === 1)));
      if (made.copied) {
        const done = await made.copied;
        if (turn !== last) return;
        if (!done) select(shown[0].pre);
        // The name of what was copied, without its explanation.
        say(!done ? t("blocked") : parts.length > 1 ? `${t("fresh")}: ${parts[0].label[language()].split(":")[0]}` : t("fresh"), !done);
      }
      if (pressed === "make") say(t("made"));
      if (tool.live?.(values)) setTimeout(tick, 1000 - (Date.now() % 1000), turn);
    } catch (e) {
      if (turn !== last) return;
      if (!e.text) console.error(e);
      empty(); say(e.text?.[language()] || e.message, true);
    } finally { clearTimeout(slow); }
  }

  const load = async (f, file) => {
    if (!file) return;
    const turn = ++last;
    try {
      if (file.size > 2e7) throw t("large");
      const bytes = await file.arrayBuffer();
      if (turn !== last) return;
      let text;
      try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: !!f.exact }).decode(bytes); } catch { throw t("binary"); }
      if (text.includes("\0")) throw t("binary");
      fill(inputs[f.id], f, text); update();
    } catch (e) { say(typeof e === "string" ? e : e.message, true); }
  };
  // A tool that failed has already said why.
  const putting = (f, what) => pasteButtons(inputs[f.id], { label: f.label[language()], ...what, changed: () => { edited = true; return update(); }, say: (text, wrong) => { if (wrong || !status.textContent) say(text, wrong); } });
  // A text that starts with a value, such as the flags of an expression, is quicker to type.
  const line = (f) => {
    const what = f.type === "text" ? !("value" in f) && {} : f.type === "file" && (!f.accept || f.accept.includes("image/")) && { text: false, image: true };
    return [what ? el("div", { className: "line" }, inputs[f.id], ...putting(f, what)) : inputs[f.id]];
  };
  const field = (f) => {
    inputs[f.id] = control(f.id in before ? { ...f, value: before[f.id] } : f, () => { edited = true; update(); });
    const label = el("label", { htmlFor: `field-${f.id}`, textContent: f.label[language()] });
    if (f.type === "file" && canHover.matches) return el("div", { className: "field file" }, label, ...line(f), el("small", { textContent: t("drop") }));
    if (f.type !== "textarea") return el("div", { className: `field ${f.type}` }, label, ...line(f));
    const picker = el("input", { type: "file", hidden: true, onchange: () => { load(f, picker.files[0]); picker.value = ""; } });
    inputs[f.id].ondrop = (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); load(f, e.dataTransfer.files[0]); } };
    return el("div", { className: `field textarea${"example" in f && !/\((optional|opcional)\)/.test(f.label.en) ? "" : " small"}` }, el("div", { className: "strip" }, label, ...putting(f), button(t("file"), () => picker.click(), { ariaLabel: `${t("file")}: ${f.label[language()]}` })), picker, inputs[f.id]);
  };
  const files = tool.fields.find((f) => f.type === "file");
  const receive = files && ((list) => { inputs[files.id].files = list; inputs[files.id].replaced?.(); edited = true; update(); });
  const use = (values) => {
    for (const f of tool.fields) if (f.id in values) { if (f.type === "checkbox") inputs[f.id].checked = values[f.id]; else fill(inputs[f.id], f, values[f.id]); }
    update();
  };
  const example = () => use(Object.fromEntries(texts.map((f) => [f.id, f.example])));
  const sample = button(t("example"), example);
  // A text that someone typed has only one result, so a new one starts without it.
  const renew = (pressed = "copy") => { for (const f of tool.fields) if (f.type === "text") fill(inputs[f.id], f, ""); update(pressed); };
  const make = () => renew("make");
  const clear = () => { drop(id); restore(null); };

  // What the tool works on goes in the main panel, and what only changes how it works, in the options.
  const isMain = (f) => needed.includes(f) || f.type === "textarea";
  const main = tool.fields.filter(isMain), options = tool.fields.filter((f) => !isMain(f));
  const shape = tool.layout || (main.some((f) => f.type === "textarea") ? "text" : "form");
  // Enter in a field does the same as "Generate and copy". Opening the tool or changing an option makes a new result without copying it.
  const actions = [
    ...(tool.again ? [el("button", { type: "submit", className: "primary", textContent: t("again") }), button(t("make"), make)] : []),
    ...(texts.length ? [sample] : []), ...(needed.length ? [button(t("clear"), clear)] : []),
  ];
  const form = el("form", { ariaLabel: t("input"), onsubmit: (e) => { e.preventDefault(); if (tool.again) renew(); } },
    ...(replaced ? [el("p", { className: "note" }, t("replaced"), " ", button(t("undo"), () => restore(replaced)))] : []),
    ...(main.length ? [el("div", { className: "main" }, ...main.map(field))] : []),
    el("div", { className: "foot" },
      ...(options.length ? [el("div", { className: "options", role: "group", ariaLabel: t("options") }, ...options.map(field))] : []),
      ...(actions.length ? [el("div", { className: "actions" }, ...actions)] : [])));

  const work = el("div", { className: `work ${shape}` });
  work.append(form, el("section", { className: "out", ariaLabel: t("result") }, el("div", { className: "strip" }, title, status, tray), out));
  document.title = `${name(id)} | Pocketbench`;
  $("view").className = "tool";
  paint(heading(id, changed), work);
  form.after(splitter(work, shape));
  drawAside(id, use);
  update();
  return { read, receive, copy: () => { const first = shown.find((part) => part.copies); if (first) copy(first); }, again: tool.again && (() => renew()), make: tool.again && make, clear: needed.length && clear, example: texts.length && example, first: main[0] ? inputs[main[0].id] : inputs[options[0]?.id] };
}
