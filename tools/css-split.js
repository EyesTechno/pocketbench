// Splits CSS in the same pieces as a browser: https://drafts.csswg.org/css-syntax/#tokenization
import { fail } from "./fail.js";

const { raw } = String;
const ESCAPE = raw`\\(?:[\da-fA-F]{1,6}\s?|[^\n\da-fA-F])`;
const LETTER = raw`(?:[\w\u0080-\uffff-]|${ESCAPE})`;
const FIRST_LETTER = raw`(?:[A-Za-z_\u0080-\uffff]|${ESCAPE})`;
const NAME = raw`(?:--|-?${FIRST_LETTER})${LETTER}*`; // margin-top, --main or \31 st
const NUMBER = raw`[+-]?(?:\d*\.\d+|\d+)(?:[eE][+-]?\d+)?`; // 1, -.5 or 2e3

// The first one that matches is what the text is. "url(" with quotes inside is a function like any other.
const KINDS = [
  ["space", raw`\s+`],
  ["comment", raw`/\*[^]*?\*/`],
  ["string", raw`"(?:[^"\\\n]|\\[^])*"|'(?:[^'\\\n]|\\[^])*'`],
  ["html", raw`<!--|-->`],
  ["number", raw`${NUMBER}(?:%|${NAME})?`],
  ["url", raw`[uU][rR][lL]\(\s*(?!["'\s])(?:[^"'()\\\s]|${ESCAPE})*\s*\)`],
  ["function", raw`${NAME}\(`],
  ["name", NAME],
  ["at", raw`@${NAME}`],
  ["hash", raw`#${LETTER}+`],
  ["open", raw`[({[]`],
  ["close", raw`[)}\]]`],
  ["mark", raw`[^]`],
];
const TOKEN = new RegExp(KINDS.map(([kind, pattern]) => `(?<${kind}>${pattern})`).join("|"), "gyu");

// These start something that never ends, or the whole of it would have matched.
const UNFINISHED = [
  [/^["']/, ["The quotes do not close.", "Las comillas no se cierran."]],
  [/^\/\*/, ["The comment does not close.", "El comentario no se cierra."]],
  [/^url\((?!\s*(?:["']|$))/i, ["The address in url() needs quotes.", "La dirección de url() necesita comillas."]],
  [
    /^(\/\/(?!\*)|#\{)/,
    ["This is SCSS or Less, and only CSS can go here.", "Esto es SCSS o Less, y aquí solo va CSS."],
  ],
  [/^(<!--|-->)/, ["This is a comment of HTML, not of CSS.", "Esto es un comentario de HTML, no de CSS."]],
];

export function failAt(text, at, [en, es]) {
  const line = text.slice(0, at).split("\n").length;
  return fail(`Line ${line}: ${en}`, `Línea ${line}: ${es}`);
}

const kindOf = ({ groups }) => KINDS.find(([kind]) => groups[kind] !== undefined)[0];

// A list of { kind, value, at }, where `at` is the place in the text.
export function split(text) {
  const tokens = [];
  for (const match of text.matchAll(TOKEN)) {
    const rest = text.slice(match.index, match.index + 200);
    const kind = kindOf(match);
    const isWhole = kind === "string" || kind === "comment" || kind === "url";
    const unfinished = !isWhole && UNFINISHED.find(([start]) => start.test(rest));
    if (unfinished) throw failAt(text, match.index, unfinished[1]);
    tokens.push({ kind, value: match[0], at: match.index });
  }
  return tokens;
}
