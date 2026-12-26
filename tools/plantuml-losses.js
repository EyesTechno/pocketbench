// Lists what is not in the Mermaid text, with its line in the PlantUML one.
import { explainReason } from "./plantuml-reasons.js";

// The reason that puml2mermaid gives for what only changes how a diagram looks.
const STYLING = "styling";
const LONGEST_LINE = 120; // Characters of the diagram to repeat.
const MOST_ENTRIES = 200;
// @startuml or @startmindmap, as puml2mermaid finds them.
const START = /^\s*@start\w/;

const WORDS = {
  en: { line: "Line", lines: "Lines", styling: "Colors, fonts and other styling are not kept" },
  es: { line: "Línea", lines: "Líneas", styling: "Los colores, las letras y otros estilos no se conservan" },
};

const shorten = (text) => (text.length > LONGEST_LINE ? `${text.slice(0, LONGEST_LINE)}…` : text);

function findStarts(source) {
  const lines = source.split("\n").map((text, i) => ({ line: i + 1, text: text.trim() }));
  return lines.filter(({ text }) => START.test(text));
}

// One entry for all of it, because it does not change what the diagram says.
function listStyling(losses, words) {
  const numbers = [...new Set(losses.map(({ line }) => line))];
  if (!numbers.length) return [];
  const name = numbers.length > 1 ? words.lines : words.line;
  return [`${name} ${shorten(numbers.join(", "))}\n${words.styling}`];
}

// `diagrams` are what puml2mermaid makes of `source`: each one has its losses, or the problem that did not let it
// convert the whole diagram.
export function listLosses(source, diagrams, lang) {
  const words = WORDS[lang];
  const starts = findStarts(source);
  const losses = diagrams.flatMap(({ problem, losses: own }, i) =>
    problem ? [{ ...starts[i], reason: problem }] : own,
  );
  const others = losses.filter(({ reason }) => reason !== STYLING);
  const styling = losses.filter(({ reason }) => reason === STYLING);
  const entries = others.map(
    ({ line, text, reason }) => `${words.line} ${line}: ${shorten(text)}\n${explainReason(reason)[lang]}`,
  );
  // A macro loses the same each time that it is used.
  return [...new Set(entries), ...listStyling(styling, words)];
}

export function writeLosses(entries) {
  const shown = entries.slice(0, MOST_ENTRIES);
  if (entries.length > MOST_ENTRIES) shown.push(`… +${entries.length - MOST_ENTRIES}`);
  return shown.join("\n\n");
}
