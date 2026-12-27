// Reads HTML as a list of blocks, which markdown-blocks.js writes. The browser reads it without running it.
//
// A block is { type, ... }: "text", "heading", "code", "quote", "list", "table" or "rule". The text inside goes in
// pieces, { text }, { code }, { image } or { isBreak }, each with the marks it is inside, from the outside in.
import { readTable } from "./html-table.js";

const names = (list) => new Set(list.split(" "));

const DROPPED = names(
  "head script style template noscript iframe object embed svg math canvas audio video select textarea button input",
);

// They only separate what they have inside from the rest.
const CONTAINERS = names(
  "address article aside body caption center dd details dialog div dl dt fieldset figcaption figure footer form " +
    "header hgroup legend li main nav p section summary table tbody td tfoot th thead tr",
);

const MARKS = {
  b: "strong",
  strong: "strong",
  dt: "strong",
  summary: "strong",
  i: "em",
  em: "em",
  cite: "em",
  dfn: "em",
  var: "em",
  s: "del",
  strike: "del",
  del: "del",
  // Markdown has nothing for these, but it takes their tags.
  sub: "sub",
  sup: "sup",
  kbd: "kbd",
  ins: "ins",
  mark: "mark",
};

const CODE = names("code samp tt");

// "language-js", "lang-js" and "highlight-source-js", which is the one of GitHub.
const LANGUAGE = /(?:^|\s)(?:lang(?:uage)?-|highlight-source-)([\w+#.-]+)/;

// Deeper than this nobody reads it, and too many levels would stop the browser.
const MOST_LEVELS = 200;

const isElement = (node) => node.nodeType === Node.ELEMENT_NODE;
const styleOf = (node) => node.getAttribute("style") || "";
const isHidden = (node) => node.hasAttribute("hidden") || /display:\s*none/i.test(styleOf(node));

// Google Docs writes bold text as a style, and puts everything inside a <b> that is not bold.
function marksOfStyle(node) {
  const style = styleOf(node);
  const marks = [];
  if (/font-weight:\s*(bold|[6-9]00)/i.test(style)) marks.push({ kind: "strong" });
  if (/font-style:\s*italic/i.test(style)) marks.push({ kind: "em" });
  return marks;
}

function marksOf(node) {
  const tag = node.localName;
  if (tag === "a") {
    const href = (node.getAttribute("href") || "").trim();
    const isUseful = href && !/^javascript:/i.test(href);
    return isUseful ? [{ kind: "link", href, title: node.getAttribute("title") }] : [];
  }
  const isPlain = /font-weight:\s*(normal|[1-5]00)/i.test(styleOf(node));
  if (MARKS[tag] === "strong" && isPlain) return [];
  return MARKS[tag] ? [{ kind: MARKS[tag] }] : marksOfStyle(node);
}

function readImage(node) {
  const src = node.getAttribute("src");
  const alt = node.getAttribute("alt") || "";
  return src ? { image: { src, alt, title: node.getAttribute("title") } } : { text: alt };
}

// The text of code. In a <pre>, some pages write each line as a <div> or end it with <br>.
function readCode(node) {
  let text = "";
  for (const child of node.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) text += child.data;
    if (!isElement(child) || DROPPED.has(child.localName)) continue;
    if (child.localName === "br") text += "\n";
    else text += readCode(child);
    if (CONTAINERS.has(child.localName) && !text.endsWith("\n")) text += "\n";
  }
  return text;
}

function languageOf(pre) {
  const places = [pre, pre.querySelector("code"), pre.parentElement];
  return places.map((place) => LANGUAGE.exec(place?.className || "")?.[1]).find(Boolean) ?? "";
}

function readList(list, level, marks) {
  const items = [];
  for (const child of list.childNodes) {
    const isItem = child.localName === "li";
    if (isItem) items.push({ blocks: readBlocks([child], level, marks), isDone: readCheckbox(child) });
    // Some programs write a list inside another without an item around it.
    else if (isElement(child) || child.data?.trim()) {
      if (!items.length) items.push({ blocks: [] });
      items.at(-1).blocks.push(...readBlocks([child], level, marks));
    }
  }
  const start = list.localName === "ol" ? Math.max(0, parseInt(list.getAttribute("start") ?? 1, 10) || 0) : null;
  return { type: "list", start, items };
}

// Whether a task is done, or undefined for an item that is not a task.
function readCheckbox(item) {
  const box = item.querySelector(":scope > input, :scope > p > input, :scope > label > input");
  return box?.type === "checkbox" ? box.checked : undefined;
}

const BLOCKS = {
  pre: (node) => [{ type: "code", language: languageOf(node), text: readCode(node).replace(/\n$/, "") }],
  hr: () => [{ type: "rule" }],
  blockquote: (node, level, marks) => [{ type: "quote", blocks: readBlocks(node.childNodes, level, marks) }],
  ul: (node, level, marks) => [readList(node, level, marks)],
  ol: (node, level, marks) => [readList(node, level, marks)],
  menu: (node, level, marks) => [readList(node, level, marks)],
};
for (const size of [1, 2, 3, 4, 5, 6]) {
  BLOCKS[`h${size}`] = (node, level, marks) => [
    { type: "heading", level: size, blocks: readBlocks(node.childNodes, level, marks) },
  ];
}

function readBlocks(nodes, level = 0, outerMarks = []) {
  const blocks = [];
  let pieces = [];
  const add = (piece, marks) => pieces.push({ ...piece, marks });
  const endText = () => {
    if (pieces.length) blocks.push({ type: "text", pieces });
    pieces = [];
  };

  // Markdown takes no links inside code, so the code goes in pieces and each link has its own inside.
  function readCodeText(node, marks) {
    if (!node.querySelector("a[href]")) return add({ code: readCode(node) }, marks);
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) add({ code: child.data }, marks);
      if (!isElement(child) || DROPPED.has(child.localName)) continue;
      if (child.localName === "br") add({ code: "\n" }, marks);
      else readCodeText(child, child.localName === "a" ? [...marks, ...marksOf(child)] : marks);
    }
  }

  function readElement(node, marks, depth) {
    const tag = node.localName;
    if (DROPPED.has(tag) || isHidden(node)) return;
    if (depth > MOST_LEVELS) return add({ text: node.textContent }, marks);
    if (tag === "br") return add({ isBreak: true }, marks);
    if (tag === "img") return add(readImage(node), marks);
    if (CODE.has(tag)) return readCodeText(node, marks);

    const special = tag === "table" ? readTable(node, (cell) => readBlocks([cell], depth, marks)) : null;
    if (special || BLOCKS[tag]) {
      endText();
      blocks.push(...(special || BLOCKS[tag](node, depth, marks)));
      return;
    }
    const inside = [...marks, ...marksOf(node)];
    if (CONTAINERS.has(tag)) endText();
    if (tag === "q") add({ text: "“" }, inside);
    readAll(node.childNodes, inside, depth);
    if (tag === "q") add({ text: "”" }, inside);
    if (CONTAINERS.has(tag)) endText();
  }

  function readAll(list, marks, depth) {
    for (const node of list) {
      if (node.nodeType === Node.TEXT_NODE) add({ text: node.data }, marks);
      if (isElement(node)) readElement(node, marks, depth + 1);
    }
  }

  readAll(nodes, outerMarks, level);
  endText();
  return blocks;
}

export const readHtml = (html) => readBlocks([new DOMParser().parseFromString(html, "text/html").body]);
