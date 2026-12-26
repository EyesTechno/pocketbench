import { element } from "./element.js";

// Shows HTML that someone else wrote. It is read without running it, and only the elements and attributes named
// here are made again.

const KEPT = new Set(
  (
    "h1 h2 h3 h4 h5 h6 p br hr ul ol li dl dt dd blockquote pre code em strong b i s del ins sub sup kbd mark " +
    "small abbr q cite details summary table thead tbody tfoot tr th td caption div span"
  ).split(" "),
);

const DROPPED = new Set(
  (
    "script style template noscript iframe object embed svg math textarea select option title head frame " +
    "frameset noembed noframes xmp plaintext audio video canvas"
  ).split(" "),
);

// Too many levels would stop the browser.
const MOST_LEVELS = 100;
const SIDES = ["left", "center", "right"];

// The page cannot ask any site for an image, so only the ones inside the text are shown.
function copyImage(node, words) {
  const src = node.getAttribute("src") || "";
  const alt = node.getAttribute("alt") || "";
  if (/^data:image\//i.test(src)) return element("img", { src, alt });
  return element("span", { className: "absent", textContent: `${words.image}: ${alt || src}` });
}

function copyElement(node) {
  const tag = node.localName;
  const made = element(tag);
  const start = node.getAttribute("start") || "";
  if (tag === "ol" && /^\d{1,9}$/.test(start)) made.start = Number(start);
  if (tag !== "td" && tag !== "th") return made;
  for (const name of ["colspan", "rowspan"]) {
    const count = node.getAttribute(name) || "";
    if (/^\d{1,3}$/.test(count)) made.setAttribute(name, count);
  }
  const side = node.getAttribute("align");
  if (SIDES.includes(side)) made.style.textAlign = side;
  return made;
}

// A link inside the text would open another tool, so only its text stays.
function copyLink(node) {
  const href = node.getAttribute("href") || "";
  const goesOut = /^(https?:|mailto:)/i.test(href);
  return goesOut ? element("a", { href, target: "_blank", rel: "noopener noreferrer" }) : null;
}

// Copies what `from` has inside into `to`.
function copy(from, to, depth, words) {
  for (const node of from.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) to.append(node.data);
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const tag = node.localName;
    if (DROPPED.has(tag)) continue;
    if (tag === "img") {
      to.append(copyImage(node, words));
      continue;
    }
    if (tag === "input") {
      if (node.type !== "checkbox") continue;
      if (to.localName === "li") to.className = "task";
      to.append(element("span", { textContent: node.checked ? "☑" : "☐" }));
      continue;
    }
    let made = null;
    if (tag === "a") made = copyLink(node);
    else if (KEPT.has(tag)) made = copyElement(node);
    if (made) to.append(made);
    // What an unknown element has inside goes where the element was.
    const inside = made || to;
    if (depth < MOST_LEVELS) copy(node, inside, depth + 1, words);
    else inside.append(node.textContent);
  }
}

export function safeHtml(html, words) {
  const box = element("div", { className: "document" });
  copy(new DOMParser().parseFromString(html, "text/html").body, box, 0, words);
  return box;
}
