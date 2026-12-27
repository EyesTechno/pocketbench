import { fail } from "./fail.js";
import { matchesPattern, readPattern } from "./gitignore-pattern.js";

// Returns null for a line without a rule.
function readRule(source, line) {
  let pattern = source.replace(/(\\.)|\s+$/g, (whole, kept) => kept ?? "");
  if (!pattern || pattern.startsWith("#")) return null;
  const not = pattern.startsWith("!");
  if (not) pattern = pattern.slice(1);
  const folder = pattern.endsWith("/");
  if (folder) pattern = pattern.slice(0, -1);
  const whole = pattern.includes("/");
  const tokens = readPattern(pattern.replace(/^\//, ""));
  return tokens?.length ? { line, source, not, folder, whole, tokens } : null;
}

export function readRules(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  return lines.map((source, i) => readRule(source, i + 1)).filter(Boolean);
}

// Returns the rule that decides, which may be a "!" rule, or undefined.
export function decide(rules, path) {
  const isFolder = path.endsWith("/");
  const parts = path.replace(/^\.?\/+|\/+$/g, "").split("/");
  let found;
  for (let i = 1; i <= parts.length; i++) {
    const here = parts.slice(0, i).join("/");
    const folder = i < parts.length || isFolder;
    const isFound = (rule) => (!rule.folder || folder) && matchesPattern(rule.tokens, rule.whole ? here : parts[i - 1]);
    found = rules.findLast(isFound);
    if (found && !found.not) return found; // Nothing inside an ignored folder can come back.
  }
  return found;
}

export default {
  name: { en: "gitignore tester", es: "Probar un .gitignore" },
  about: {
    en: "See which files a .gitignore leaves out, and which rule does it",
    es: "Mira qué archivos excluye un .gitignore y qué regla lo hace",
  },
  category: "text",
  fields: [
    {
      id: "rules",
      type: "textarea",
      label: { en: ".gitignore", es: ".gitignore" },
      example: "node_modules/\n*.log\n!important.log\n/build\ndocs/**/*.pdf",
    },
    {
      id: "paths",
      type: "textarea",
      label: {
        en: "Paths, one per line (folders end in /)",
        es: "Rutas, una por línea (las carpetas acaban en /)",
      },
      example: [
        "src/app.js",
        "node_modules/a/index.js",
        "debug.log",
        "important.log",
        "build/",
        "src/build/x.js",
        "docs/2026/may/report.pdf",
      ].join("\n"),
    },
  ],

  run({ rules, paths }, lang) {
    const list = readRules(rules);
    const files = paths.split(/\r?\n/).filter((path) => path.trim());
    if (!files.length) throw fail("Type at least one path.", "Escribe al menos una ruta.");
    const word = lang === "es" ? "línea" : "line";
    const ignored = [];
    const kept = [];
    for (const path of files) {
      const rule = decide(list, path);
      const why = rule ? `  ← ${word} ${rule.line}: ${rule.source}` : "";
      (rule && !rule.not ? ignored : kept).push(path + why);
    }
    return [
      { label: { en: `Ignored: ${ignored.length}`, es: `Ignoradas: ${ignored.length}` }, value: ignored.join("\n") },
      { label: { en: `Not ignored: ${kept.length}`, es: `No ignoradas: ${kept.length}` }, value: kept.join("\n") },
    ].filter((part) => part.value);
  },
};
