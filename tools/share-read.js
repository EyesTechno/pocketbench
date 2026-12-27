// Reads the tags of a page that matter when someone shares it. It works without a browser.
import { decode } from "./entities.js";

const { raw } = String;
const HIDDEN = "script|style|svg|template|noscript|textarea"; // Their content is not part of the page, or has other titles.
const ATTRIBUTES = raw`(?:"[^"]*"|'[^']*'|[^"'>]+)*`;
const TAG = new RegExp(
  [
    raw`<!--[^]*?(?:-->|$)`,
    raw`<(?<hidden>${HIDDEN})\b[^]*?(?:</\k<hidden>\s*>|$)`,
    raw`<title\b[^>]*>(?<title>[^]*?)(?:</title\s*>|$)`,
    raw`<(?<name>meta|link)\b(?<attributes>${ATTRIBUTES})>?`,
  ].join("|"),
  "gi",
);
const ATTRIBUTE = /([^\s"'=<>/]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

const clean = (text, isAttribute) => decode(text, isAttribute).replace(/\s+/g, " ").trim();

function readAttributes(source) {
  const pairs = Array.from(source.matchAll(ATTRIBUTE), ([, name, double, single, bare]) => [
    name.toLowerCase(),
    clean(double ?? single ?? bare ?? "", true),
  ]);
  // The first one counts when a name is twice.
  return Object.fromEntries(pairs.reverse());
}

// The name of each tag with its first value, such as og:title. The title goes as "title" and the address as "canonical".
function readTags(html) {
  const tags = new Map();
  const add = (name, content, attribute) => {
    if (name && content && !tags.has(name)) tags.set(name, { content, attribute });
  };
  for (const { groups } of html.matchAll(TAG)) {
    if (groups.title !== undefined) add("title", clean(groups.title));
    if (!groups.name) continue;
    const { property, name, content, rel, href } = readAttributes(groups.attributes);
    if (groups.name.toLowerCase() === "link") {
      if (/\bcanonical\b/i.test(rel)) add("canonical", href);
    } else add((property || name || "").toLowerCase(), content, property ? "property" : "name");
  }
  return tags;
}

// The names that say each thing, the most used first.
const SOURCES = {
  title: ["og:title", "twitter:title", "title"],
  description: ["og:description", "twitter:description", "description"],
  url: ["og:url", "canonical"],
  image: ["og:image", "og:image:url", "og:image:secure_url", "twitter:image", "twitter:image:src"],
  alt: ["og:image:alt", "twitter:image:alt"],
  site: ["og:site_name"],
  kind: ["og:type"],
  card: ["twitter:card"],
  pageTitle: ["title"],
  pageDescription: ["description"],
  width: ["og:image:width"],
  height: ["og:image:height"],
};
const KNOWN = new Set(Object.values(SOURCES).flat());

// A page, with the tags it already has in `tags` and the ones that this tool does not write in `others`.
export function readPage(html) {
  const tags = readTags(html);
  const find = (names) => names.map((name) => tags.get(name)?.content).find(Boolean) ?? "";
  const { width, height, ...page } = Object.fromEntries(
    Object.entries(SOURCES).map(([field, names]) => [field, find(names)]),
  );
  const others = [...tags]
    .filter(([name]) => !KNOWN.has(name) && /^(og|twitter|article|fb|book|profile|product):/.test(name))
    .map(([name, { attribute, content }]) => [attribute, name, content]);
  const hasSize = Number(width) > 0 && Number(height) > 0;
  return {
    ...page,
    kind: page.kind || "website",
    card: page.card || "summary_large_image",
    size: hasSize ? { width: Number(width), height: Number(height) } : undefined,
    others,
    tags,
  };
}
