// The start page: what to do with a text, the tools for every day and all the others by category.
import * as tools from "../tools/index.js";
import { $, button, el, favourites, language, name, t } from "./base.js";
import { forFile, keep, kept, put, target } from "./bench.js";
import { chosen, generate, partsOf, select } from "./run.js";
import { guess } from "./guess.js";
import { pasteButtons } from "./paste.js";
import { byCategory, recentRows } from "./side.js";

const OFTEN = ["json", "diff", "jwt", "uuid", "imageBase64", "base64", "timestamp", "regex", "imageConvert", "password", "people", "color"];

// A favourite generator works from the list, with the options of the last time.
function quick(id) {
  const tool = tools[id], status = el("p", { role: "status" }), out = el("div");
  let last = 0;
  const run = async () => {
    const turn = ++last;
    status.textContent = "";
    try {
      const values = { ...Object.fromEntries(tool.fields.map((f) => [f.id, f.value ?? (f.type === "checkbox" ? false : f.options ? Object.keys(f.options)[0] : "")])), ...chosen(id) };
      const { result, copied } = generate(id, values), [{ label, value }] = partsOf(await result);
      if (turn !== last) return;
      const pre = el("pre", { tabIndex: 0, role: "group", ariaLabel: label[language()], textContent: value });
      out.replaceChildren(pre);
      const done = await copied;
      if (turn !== last) return;
      if (!done) select(pre);
      status.textContent = t(done ? "fresh" : "blocked");
    } catch (e) { if (turn === last) { out.replaceChildren(); status.textContent = e.text?.[language()] || e.message; } }
  };
  return el("div", { className: "quick" }, button(t("again"), run, { ariaLabel: `${t("again")}: ${name(id)}` }), status, out);
}

export function drawHome({ go }) {
  const area = el("textarea", { id: "anything", rows: 3, spellcheck: false }), answer = el("div", { className: "guesses", role: "group", ariaLabel: t("pasted") }), status = el("p", { role: "status" });
  const offer = (found) => answer.replaceChildren(...(found.length ? [el("span", { textContent: t("pasted"), ariaHidden: "true" })] : []), ...found.map(([id, open]) => button(name(id), open)));
  area.oninput = () => {
    const found = guess(area.value).filter(([id]) => Object.hasOwn(tools, id) && target(id, area.value.trim()));
    offer(found.map(([id, options]) => [id, () => { const text = target(id, "\n") ? area.value : area.value.trim(); go(id, put(id, text, options)); }]));
  };
  // Files dropped or pasted here.
  const receive = (list) => { const files = [...list]; area.value = files.map((file) => file.name).join("\n"); area.replaced(); offer(forFile(files[0]).map(([id, field]) => [id, () => { keep(id, { ...kept(id), [field.id]: field.multiple ? files : files[0] }); go(id); }])); };
  area.addEventListener("input", () => { status.textContent = ""; });
  const putting = pasteButtons(area, { label: t("input"), image: true, files: receive, changed: () => area.oninput(), say: (text, wrong = false) => { status.textContent = text; status.classList.toggle("wrong", wrong); } });
  const links = (ids, ready) => el("ul", { className: "links" }, ...ids.map((id) => el("li", {}, el("a", { href: `#${id}` }, el("strong", { textContent: name(id) }), el("span", { textContent: tools[id].about[language()] })), ...(ready && tools[id].again ? [quick(id)] : []))));
  const group = (title, ids, className = "") => (ids.length ? [el("section", { className }, el("h2", { textContent: title }), links(ids, ids === starred))] : []);
  const starred = favourites();
  document.title = "Pocketbench";
  $("view").className = "home";
  $("view").replaceChildren(
    el("header", {}, el("h1", { textContent: "Pocketbench" }), el("p", {}, el("strong", { textContent: `${Object.keys(tools).length} ${t("count")}. ` }), t("lead"))),
    el("div", { className: "paste" }, el("div", { className: "top" }, el("label", { htmlFor: "anything", textContent: t("paste") }), ...putting), area, status, answer),
    ...group(t("favourites"), starred), ...group(t("recent"), recentRows().filter((id) => id && !starred.includes(id)), "narrow"),
    ...group(t("often"), OFTEN.filter((id) => Object.hasOwn(tools, id) && !starred.includes(id))),
    el("section", { className: "all" }, el("h2", { textContent: t("all") }), el("div", { className: "groups" }, ...byCategory().map(([, title, ids]) => el("details", {}, el("summary", {}, title, el("span", { textContent: ids.length })), el("ul", {}, ...ids.map((id) => el("li", {}, el("a", { href: `#${id}`, textContent: name(id) })))))))));
  return receive;
}
