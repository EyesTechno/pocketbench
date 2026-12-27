import { fail } from "./fail.js";
import { WORDS } from "./sql-clauses.js";
import { inOneRow, Lines } from "./sql-lines.js";
import { isComment } from "./sql-spaces.js";
import { split } from "./sql-split.js";
import { nest } from "./sql-tree.js";

const LIMIT = 300000;

// Only some databases escape a quote with \'. In the others the text would not end where it seems.
const read = (text) => split(text, false) || split(text, true);

// What a database reads: everything but the comments, the spaces and the size of the words.
const meaning = (tokens) =>
  JSON.stringify(tokens?.filter((token) => !isComment(token)).map(({ kind, value, low }) => [kind, low || value]));

// A comment up to the end of the line, for a text of one line. What it says cannot start or end another comment.
function writeAsBlock(comment) {
  const words = comment.replace(/^(--|#)\s*/, "");
  return `/* ${words.replaceAll("*/", "* /").replaceAll("/*", "/ *")} */`;
}

function writer(letters, isOneLine) {
  return ({ kind, value, low }) => {
    if (kind === "comment" && isOneLine) return writeAsBlock(value);
    if (letters === "keep" || !WORDS.has(low)) return value;
    return letters === "upper" ? value.toUpperCase() : low;
  };
}

export default {
  name: { en: "SQL formatter", es: "Formatear SQL" },
  about: {
    en: "Put a query in order, with a line for each part, or in a single line",
    es: "Ordena una consulta, con una línea para cada parte, o ponla en una sola línea",
  },
  category: "data",
  file: "query.sql",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "SQL", es: "SQL" },
      example:
        "select u.id, u.name, count(o.id) as orders, sum(o.total) as spent from users u " +
        "left join orders o on o.user_id = u.id and o.status in ('paid','sent') " +
        "where u.created_at >= '2026-01-01' and (u.country = 'ES' or u.country = 'IE') " +
        "group by u.id, u.name having count(o.id) > 3 order by spent desc limit 10;",
    },
    {
      id: "indent",
      type: "select",
      label: { en: "Indentation", es: "Sangría" },
      options: {
        2: { en: "2 spaces", es: "2 espacios" },
        4: { en: "4 spaces", es: "4 espacios" },
        tab: { en: "Tabs", es: "Tabuladores" },
        none: { en: "All in one line", es: "Todo en una línea" },
      },
    },
    {
      id: "letters",
      type: "select",
      label: { en: "Words of SQL", es: "Palabras de SQL" },
      options: {
        upper: { en: "In capitals: SELECT", es: "En mayúsculas: SELECT" },
        lower: { en: "In small letters: select", es: "En minúsculas: select" },
        keep: { en: "As they are", es: "Como están" },
      },
    },
  ],

  run({ text, indent, letters }) {
    if (!text.trim()) throw fail("Paste a query.", "Pega una consulta.");
    if (text.length > LIMIT) {
      throw fail(
        "This text is too long: the limit is 300,000 characters.",
        "Este texto es demasiado largo: el límite son 300.000 caracteres.",
      );
    }
    const tokens = read(text);
    if (!tokens) throw fail("A quote or a comment is not closed.", "Hay unas comillas o un comentario sin cerrar.");
    const items = nest(tokens);
    if (!items) {
      throw fail(
        "A parenthesis or a CASE is not closed, or one is closed twice.",
        "Hay un paréntesis o un CASE sin cerrar, o cerrado dos veces.",
      );
    }

    const isOneLine = indent === "none";
    const write = writer(letters, isOneLine);
    const tab = indent === "tab" ? "\t" : " ".repeat(Number(indent) || 0);
    const result = isOneLine ? inOneRow(items, write, { allowBreaks: true }) : new Lines(write, tab).format(items);
    if (meaning(read(result)) !== meaning(tokens)) {
      throw fail(
        "This text cannot be put in order without changing it.",
        "Este texto no se puede ordenar sin cambiarlo.",
      );
    }
    return result;
  },
};
