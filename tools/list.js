import { fail } from "./fail.js";

const isNumber = (text) => /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(text);

const FORMATS = {
  json: { open: "[", close: "]", text: (item) => JSON.stringify(item) },
  sql: { open: "(", close: ")", text: (item) => `'${item.replaceAll("'", "''")}'` },
  // zsh replaces =name with the path of that program.
  shell: {
    gap: " ",
    text: (item) => (/^[\w@%+:,./-][\w@%+=:,./-]*$/.test(item) ? item : `'${item.replaceAll("'", "'\\''")}'`),
  },
  regex: { open: "(?:", close: ")", gap: "|", text: (item) => item.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&") },
  plain: { text: (item) => item },
};

function write({ text, format, numbers, wrap }) {
  const items = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const { open = "", close = "", gap = ", ", text: one } = FORMATS[format];
  if (!items.length) throw fail("Type at least one value.", "Escribe al menos un valor.");
  const parts = items.map((item) =>
    numbers && isNumber(item) && (format === "json" || format === "sql") ? item : one(item),
  );
  // A line break would change a regular expression.
  if (!wrap || format === "regex") return open + parts.join(gap) + close;
  if (format === "shell") return parts.join(" \\\n  ");
  return open ? `${open}\n  ${parts.join(",\n  ")}\n${close}` : parts.join(",\n");
}

export default {
  name: { en: "Lines to list", es: "Líneas a lista" },
  about: {
    en: "Join lines into a JSON list, an SQL IN, shell arguments and more",
    es: "Une líneas en una lista JSON, un IN de SQL, argumentos de consola y más",
  },
  category: "text",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Values, one per line", es: "Valores, uno por línea" },
      example: "Ada\nO'Brien\n42",
    },
    {
      id: "format",
      type: "select",
      label: { en: "Write as", es: "Escribir como" },
      options: {
        json: { en: "JSON, JavaScript or Python list", es: "Lista de JSON, JavaScript o Python" },
        sql: { en: "SQL list, for IN (…)", es: "Lista de SQL, para IN (…)" },
        shell: { en: "Shell arguments", es: "Argumentos de consola" },
        regex: { en: "Regular expression", es: "Expresión regular" },
        plain: { en: "Text with commas", es: "Texto con comas" },
      },
    },
    {
      id: "numbers",
      type: "checkbox",
      label: { en: "Leave numbers without quotes", es: "Dejar los números sin comillas" },
    },
    {
      id: "wrap",
      type: "checkbox",
      label: { en: "One per line", es: "Uno por línea" },
    },
  ],

  run(values, lang = "en") {
    const value = write(values);
    // Standard SQL takes \ as it is, so doubling it for everyone would be wrong.
    if (values.format !== "sql" || !value.includes("\\")) return value;
    return [
      { label: { en: "Result", es: "Resultado" }, value },
      {
        label: { en: "Keep in mind", es: "Ten en cuenta" },
        value: {
          en:
            "Not for MySQL or MariaDB: they read \\ as an escape, unless NO_BACKSLASH_ESCAPES is on. Write " +
            "each \\ twice there.",
          es:
            "No sirve para MySQL ni MariaDB: leen \\ como escape, salvo con NO_BACKSLASH_ESCAPES. Ahí escribe " +
            "cada \\ dos veces.",
        }[lang],
      },
    ];
  },
};
