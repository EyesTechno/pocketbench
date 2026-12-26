// Shows HTML that someone else wrote. It is read without running it, and only the elements and attributes named here are made again.
const KEPT = new Set("h1 h2 h3 h4 h5 h6 p br hr ul ol li dl dt dd blockquote pre code em strong b i s del ins sub sup kbd mark small abbr q cite details summary table thead tbody tfoot tr th td caption div span".split(" "));
const DROPPED = new Set("script style template noscript iframe object embed svg math textarea select option title head frame frameset noembed noframes xmp plaintext audio video canvas".split(" "));
const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);

function copy(from, to, depth, words) {
  for (const node of from.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) { to.append(node.data); continue; }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const tag = node.localName;
    if (DROPPED.has(tag)) continue;
    let next = to;
    if (tag === "a") {
      const href = node.getAttribute("href") || "";
      // A link inside the text would open another tool, so it stays as text.
      if (/^(https?:|mailto:)/i.test(href)) next = make("a", { href, target: "_blank", rel: "noopener noreferrer" });
    } else if (tag === "img") {
      const src = node.getAttribute("src") || "", alt = node.getAttribute("alt") || "";
      // The page cannot ask any site for an image.
      to.append(/^data:image\//i.test(src) ? make("img", { src, alt }) : make("span", { className: "absent", textContent: `${words.image}: ${alt || src}` }));
      continue;
    } else if (tag === "input") {
      if (node.type !== "checkbox") continue;
      if (to.localName === "li") to.className = "task";
      to.append(make("span", { textContent: node.checked ? "☑" : "☐" }));
      continue;
    } else if (KEPT.has(tag)) {
      next = make(tag);
      if (tag === "ol" && /^\d{1,9}$/.test(node.getAttribute("start") || "")) next.start = Number(node.getAttribute("start"));
      for (const side of ["colspan", "rowspan"]) if (/^t[dh]$/.test(tag) && /^\d{1,3}$/.test(node.getAttribute(side) || "")) next.setAttribute(side, node.getAttribute(side));
      const align = node.getAttribute("align");
      if (/^t[dh]$/.test(tag) && ["left", "center", "right"].includes(align)) next.style.textAlign = align;
    }
    if (next !== to) to.append(next);
    // Too many levels would stop the browser.
    if (depth < 100) copy(node, next, depth + 1, words); else next.append(node.textContent);
  }
}

export function safeHtml(html, words) {
  const box = make("div", { className: "document" });
  copy(new DOMParser().parseFromString(html, "text/html").body, box, 0, words);
  return box;
}
