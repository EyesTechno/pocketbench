// Writes the nodes of css-tree.js again, with a line for each thing or as small as possible.
import { AT_RULE, SELECTOR, VALUE, write } from "./css-spaces.js";
import { opens, trim } from "./css-tree.js";

const WIDE = 100;
const LICENSE = "/*!"; // How the comments that have to stay start.

const isAtRule = ({ prelude }) => prelude[0]?.kind === "at";
const isBlock = (node) => node?.type === "rule";
const writeName = (tokens) => tokens.map(({ value }) => value).join("");

// The tokens between the commas that are not inside brackets.
function splitList(tokens) {
  const parts = [[]];
  let depth = 0;
  for (const token of tokens) {
    if (opens(token)) depth++;
    if (token.kind === "close") depth--;
    if (token.value === "," && !depth) parts.push([]);
    else parts.at(-1).push(token);
  }
  return parts;
}

// An old filter of Internet Explorer reads all the figures of a color.
const keepsColors = (name) => /filter$/i.test(name);

class Lines {
  #tab;
  #lines = [];

  constructor(tab) {
    this.#tab = tab;
  }

  write(nodes) {
    this.#nodes(nodes, 0);
    return `${this.#lines.join("\n")}\n`;
  }

  #nodes(nodes, level) {
    nodes.forEach((node, i) => {
      const previous = nodes[i - 1];
      if (node.type === "comment" && node.isBeside && previous && !isBlock(previous)) {
        this.#lines[this.#lines.length - 1] += ` ${node.text}`;
        return;
      }
      if (previous && this.#needsGap(previous, node)) this.#lines.push("");
      this.#node(node, level);
    });
  }

  #needsGap(previous, node) {
    if (node.isApart) return true;
    return previous.type !== "comment" && (isBlock(previous) || isBlock(node));
  }

  #node(node, level) {
    const pad = this.#tab.repeat(level);
    if (node.type === "comment") {
      // The stars of a long comment stay in their column.
      this.#lines.push(pad + node.text.replace(/\n[ \t]*\*/g, `\n${pad} *`));
    } else if (node.type === "statement") {
      this.#lines.push(`${pad}${write(node.prelude, { context: AT_RULE })};`);
    } else if (node.type === "declaration") {
      this.#lines.push(`${pad}${this.#declaration(node, level)};`);
    } else {
      this.#rule(node, level);
    }
  }

  #rule({ prelude, children }, level) {
    const pad = this.#tab.repeat(level);
    const start = `${pad}${isAtRule({ prelude }) ? write(prelude, { context: AT_RULE }) : this.#selector(prelude, pad)}`;
    const opening = `${start}${prelude.length ? " " : ""}{`;
    if (!children.length) {
      this.#lines.push(`${opening}}`);
      return;
    }
    this.#lines.push(opening);
    this.#nodes(children, level + 1);
    this.#lines.push(`${pad}}`);
  }

  // One line for each selector of a list, but not for the steps of an animation.
  #selector(prelude, pad) {
    const isStep = prelude[0]?.kind === "number";
    if (isStep) return write(prelude, { context: SELECTOR });
    return splitList(prelude)
      .map((tokens) => write(tokens, { context: SELECTOR }))
      .join(`,\n${pad}`);
  }

  #declaration({ name, value, custom }, level) {
    const pad = (deeper) => this.#tab.repeat(level + deeper);
    if (!name) return write(value, { context: VALUE, pad });
    const start = `${writeName(name)}:`;
    if (custom !== undefined) return `${start} ${custom}`;
    const startsBelow = value[0]?.kind === "space" && value[0].value.includes("\n");
    const text = write(value, { context: VALUE, pad });
    if (startsBelow) return `${start}\n${pad(1)}${text}`;
    const line = `${start} ${text}`;
    const parts = splitList(value);
    if (line.length <= WIDE || line.includes("\n") || parts.length < 2) return line;
    const below = parts.map((tokens) => pad(1) + write(tokens, { context: VALUE, pad }));
    return `${start}\n${below.join(",\n")}`;
  }
}

export const writeLines = (nodes, tab) => new Lines(tab).write(nodes);

function writeSmallNode(node) {
  if (node.type === "comment") return node.text;
  if (node.type === "statement") return `${write(node.prelude, { context: AT_RULE, isSmall: true })};`;
  if (node.type === "rule") {
    const context = isAtRule(node) ? AT_RULE : SELECTOR;
    return `${write(node.prelude, { context, isSmall: true })}{${writeSmall(node.children)}}`;
  }
  const { name, value, custom } = node;
  if (!name) return `${write(value, { context: VALUE, isSmall: true })};`;
  const start = writeName(trim(name.filter(({ kind }) => kind !== "comment")));
  // Some browsers want something after the colon.
  if (custom !== undefined) return `${start}:${custom || " "};`;
  return `${start}:${write(value, { context: VALUE, isSmall: true, keepsColors: keepsColors(start) })};`;
}

// Everything in one line, without the comments that are not a license.
export function writeSmall(nodes) {
  const isWritten = ({ type, text }) => type !== "comment" || text.startsWith(LICENSE);
  const written = nodes.filter(isWritten);
  const text = written.map(writeSmallNode).join("");
  const last = written.at(-1);
  // The last ; of a block says nothing, except after an at-rule or an empty value.
  const canDrop = last?.type === "declaration" && last.custom !== "";
  return canDrop ? text.slice(0, -1) : text;
}
