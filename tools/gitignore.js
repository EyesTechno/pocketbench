import { fail } from "./fail.js";

// Names such as [[:alpha:]].
const CLASSES = {
  alnum: /[a-z\d]/i,
  alpha: /[a-z]/i,
  blank: /[ \t]/,
  cntrl: /[\0-\x1f\x7f]/,
  digit: /\d/,
  graph: /[!-~]/,
  lower: /[a-z]/,
  print: /[ -~]/,
  punct: /[!-/:-@[-`{-~]/,
  space: /\s/,
  upper: /[A-Z]/,
  xdigit: /[\da-f]/i,
};

// The matching rules of gitignore(5). Works on tokens instead of building a RegExp, which could take forever with many
// stars. Returns null if the pattern cannot match anything.
function tokenize(pattern) {
  const tokens = [];
  let at = 0;

  function readStars() {
    const start = at;
    while (pattern[at] === "*") at++;
    // Git compares the plain start of a pattern apart, so in "a**/b" the stars count as if they came first.
    const isFirst = pattern[start - 1] === "/" || !/[*?[\\]/.test(pattern.slice(0, start));
    const isDouble = at - start > 1 && isFirst;
    if (isDouble && (at === pattern.length || pattern.startsWith("\\/", at))) return { star: true, deep: true };
    if (!isDouble || pattern[at] !== "/") return { star: true };
    at++;
    return { folders: true };
  }

  // A character of a set, which can have a \ before.
  function readMember() {
    if (pattern[at] === "\\") at++;
    return pattern[at++];
  }

  // Reads what goes inside [...] and returns its tests, or null if it is wrong.
  function readSet() {
    const tests = [];
    // A ] that comes first is one more character.
    while (!tests.length || pattern[at] !== "]") {
      if (at >= pattern.length) return null;
      const [named, name] = /^\[:([a-z]+):\]/.exec(pattern.slice(at)) || [];
      if (named) {
        if (!Object.hasOwn(CLASSES, name)) return null;
        tests.push((character) => CLASSES[name].test(character));
        at += named.length;
        continue;
      }
      const low = readMember();
      const isRange = pattern[at] === "-" && pattern[at + 1] !== undefined && pattern[at + 1] !== "]";
      if (isRange) at++;
      const high = isRange ? readMember() : low;
      if (low === undefined || high === undefined) return null;
      tests.push((character) => character >= low && character <= high);
    }
    at++;
    return tests;
  }

  while (at < pattern.length) {
    const next = pattern[at];
    if (next === "*") {
      tokens.push(readStars());
      continue;
    }
    at++;
    if (next === "?") {
      tokens.push({ any: true });
    } else if (next === "[") {
      const not = pattern[at] === "!" || pattern[at] === "^";
      if (not) at++;
      const set = readSet();
      if (!set) return null;
      tokens.push({ set, not });
    } else if (next === "\\") {
      if (at === pattern.length) return null;
      tokens.push({ char: pattern[at] });
      at++;
    } else {
      tokens.push({ char: next });
    }
  }
  return tokens;
}

function matchesOne(token, character) {
  if (token.char) return character === token.char;
  if (character === "/") return false;
  return token.any || token.set.some((test) => test(character)) !== token.not;
}

// Where a token can end, from the positions where the ones before it can.
function advance(token, reached, text) {
  const next = new Uint8Array(text.length + 1);
  let isOpen = 0; // Whether a star that started before can still go on.
  for (let i = 0; i <= text.length; i++) {
    const afterSlash = i > 0 && text[i - 1] === "/";
    if (token.star) {
      if (afterSlash && !token.deep) isOpen = 0;
      isOpen ||= reached[i];
      next[i] = isOpen;
    } else if (token.folders) {
      next[i] = reached[i] || (afterSlash && isOpen) ? 1 : 0;
      isOpen ||= reached[i];
    } else if (i > 0 && reached[i - 1] && matchesOne(token, text[i - 1])) {
      next[i] = 1;
    }
  }
  return next;
}

function matches(tokens, text) {
  // Each position says whether the tokens so far can end there.
  let reached = new Uint8Array(text.length + 1);
  reached[0] = 1;
  for (const token of tokens) reached = advance(token, reached, text);
  return !!reached[text.length];
}

export function readRules(text) {
  const rules = [];
  text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .forEach((source, i) => {
      let pattern = source.replace(/(\\.)|\s+$/g, (whole, kept) => kept ?? "");
      if (!pattern || pattern.startsWith("#")) return;
      const not = pattern.startsWith("!");
      if (not) pattern = pattern.slice(1);
      const folder = pattern.endsWith("/");
      if (folder) pattern = pattern.slice(0, -1);
      const whole = pattern.includes("/");
      const list = tokenize(pattern.replace(/^\//, ""));
      if (list?.length) rules.push({ line: i + 1, source, not, folder, whole, list });
    });
  return rules;
}

// Returns the rule that decides, which may be a "!" rule, or undefined.
export function decide(rules, path) {
  const isFolder = path.endsWith("/");
  const parts = path.replace(/^\.?\/+|\/+$/g, "").split("/");
  let found;
  for (let i = 1; i <= parts.length; i++) {
    const here = parts.slice(0, i).join("/");
    const folder = i < parts.length || isFolder;
    found = rules.findLast((rule) => (!rule.folder || folder) && matches(rule.list, rule.whole ? here : parts[i - 1]));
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
