// Writes a value as YAML that any reader understands in the same way.
import { isTree } from "./parse-json.js";

// Words that some YAML reader takes for true, false or null.
const RESERVED = /^(?:true|false|null|yes|no|on|off|y|n)$/i;

const quoted = (text) =>
  JSON.stringify(text).replace(
    /[\x7f-\x9f\u2028\u2029\ufeff]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );

// A text without quotes, if no reader would take it for something else.
function writeText(text) {
  const isPlain = /^[\p{L}_/][\p{L}\p{M}\p{N}_ ./@+-]*$/u.test(text) && !text.endsWith(" ");
  return isPlain && !RESERVED.test(text) ? text : quoted(text);
}

// YAML 1.1 readers take 1e+21 for text, but not 1.0e+21.
const plain = (value) => JSON.stringify(value).replace(/^(-?\d+)e/i, "$1.0e");
const hasContent = (value) => isTree(value) && Object.keys(value).length > 0;

// Text with several lines reads better as a block, if nothing in it would be lost.
function writeBlock(text, pad) {
  const hasLines = /^[^\s][^]*\n/.test(text);
  const hasControl = /[^\P{C}\n\t]|[\u2028\u2029]/u.test(text);
  const hasSpacesAtEnd = /\n\n$/.test(text) || /[ \t](?:\n|$)/.test(text);
  if (!hasLines || hasControl || hasSpacesAtEnd) return quoted(text);
  const hasLastBreak = text.endsWith("\n");
  const lines = (hasLastBreak ? text.slice(0, -1) : text).split("\n");
  return [hasLastBreak ? "|" : "|-", ...lines.map((line) => (line ? pad + line : ""))].join("\n");
}

function writeScalar(value, pad) {
  if (typeof value !== "string") return plain(value);
  return value.includes("\n") ? writeBlock(value, pad) : writeText(value);
}

// A list or an object with something inside.
function writeTree(value, depth) {
  const pad = "  ".repeat(depth);
  const inner = `${pad}  `;
  if (Array.isArray(value)) {
    const items = value.map((item) =>
      hasContent(item) ? writeTree(item, depth + 1).trimStart() : writeScalar(item, inner),
    );
    return items.map((item) => `${pad}- ${item}`).join("\n");
  }
  const entries = Object.keys(value).map((key) => {
    const child = value[key];
    const written = hasContent(child) ? `\n${writeTree(child, depth + 1)}` : ` ${writeScalar(child, inner)}`;
    return `${pad}${writeText(key)}:${written}`;
  });
  return entries.join("\n");
}

export function writeYaml(value) {
  if (hasContent(value)) return writeTree(value, 0);
  return typeof value === "string" ? quoted(value) : plain(value);
}
