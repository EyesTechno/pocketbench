// Formats CSS and checks that the result is the same for a browser.
import { fail } from "./fail.js";
import { writeLines, writeSmall } from "./css-lines.js";
import { parse } from "./css-tree.js";

const isInRules = (nodes) => nodes.some(({ type }) => type === "rule" || type === "statement");

// What a browser understands of some CSS, written by the browser itself. It leaves out what it does not know, and
// values with var() as they were, so their spaces have to be made the same.
function understood(text, hasRules) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(hasRules ? text : `a{${text}}`);
  return Array.from(sheet.cssRules, ({ cssText }) => writeSmall(parse(cssText))).join("\n");
}

// Both ways of writing it are checked: what this tool reads in the result, and what the browser does.
function isSame(before, after, nodes) {
  if (writeSmall(parse(after)) !== writeSmall(nodes)) return false;
  if (typeof CSSStyleSheet === "undefined") return true;
  const hasRules = isInRules(nodes);
  return understood(before, hasRules) === understood(after, hasRules);
}

// `tab` is null for the smallest result.
export function format(text, tab) {
  const nodes = parse(text);
  const result = tab === null ? writeSmall(nodes) : writeLines(nodes, tab);
  if (!isSame(text, result, nodes)) {
    throw fail(
      "This CSS cannot be put in order without changing what it does.",
      "Este CSS no se puede ordenar sin cambiar lo que hace.",
    );
  }
  return result;
}
