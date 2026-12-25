import { fail } from "./fail.js";

// The matching rules of gitignore(5). Works on tokens instead of building a RegExp, which could take forever with many stars.
function tokens(pattern) {
  const out = [];
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\") { if (++i === pattern.length) return null; out.push({ char: pattern[i] }); }
    else if (c === "?") out.push({ any: true });
    else if (c === "*") {
      const start = i;
      while (pattern[i + 1] === "*") i++;
      // Git compares the plain start of a pattern apart, so in "a**/b" the stars count as if they came first.
      const alone = i > start && (pattern[start - 1] === "/" || !/[*?[\\]/.test(pattern.slice(0, start)));
      if (alone && (i === pattern.length - 1 || pattern.startsWith("\\/", i + 1))) out.push({ star: true, deep: true });
      else if (alone && pattern[i + 1] === "/") { out.push({ folders: true }); i++; }
      else out.push({ star: true });
    } else if (c === "[") {
      const set = [];
      let at = i + 1;
      const not = pattern[at] === "!" || pattern[at] === "^";
      if (not) at++;
      for (let first = true; first || pattern[at] !== "]"; first = false) {
        if (at >= pattern.length) return null;
        const named = /^\[:([a-z]+):\]/.exec(pattern.slice(at));
        if (named) { if (!Object.hasOwn(CLASSES, named[1])) return null; set.push(CLASSES[named[1]]); at += named[0].length; continue; }
        const read = () => { if (pattern[at] === "\\") at++; return pattern[at++]; };
        const low = read();
        if (low === undefined) return null;
        if (pattern[at] === "-" && pattern[at + 1] !== undefined && pattern[at + 1] !== "]") { at++; const high = read(); if (high === undefined) return null; set.push((x) => x >= low && x <= high); } else set.push((x) => x === low);
      }
      out.push({ set, not }); i = at;
    } else out.push({ char: c });
  }
  return out;
}
const CLASSES = Object.fromEntries(Object.entries({ alnum: /[a-z\d]/i, alpha: /[a-z]/i, blank: /[ \t]/, cntrl: /[\0-\x1f\x7f]/, digit: /\d/, graph: /[!-~]/, lower: /[a-z]/, print: /[ -~]/, punct: /[!-/:-@[-`{-~]/, space: /\s/, upper: /[A-Z]/, xdigit: /[\da-f]/i }).map(([name, test]) => [name, (x) => test.test(x)]));

function matches(list, text) {
  // reach[i] says whether the tokens so far can end at position i of the text.
  let reach = new Uint8Array(text.length + 1);
  reach[0] = 1;
  for (const t of list) {
    const next = new Uint8Array(text.length + 1);
    if (t.star) for (let i = 0, on = 0; i <= text.length; i++) { if (i && !t.deep && text[i - 1] === "/") on = 0; on ||= reach[i]; next[i] = on; }
    else if (t.folders) for (let i = 0, on = 0; i <= text.length; i++) { if (reach[i]) next[i] = 1; if (on && text[i - 1] === "/") next[i] = 1; on ||= reach[i]; }
    else for (let i = 0; i < text.length; i++) if (reach[i]) { const c = text[i]; if (t.char ? c === t.char : c !== "/" && (t.any || t.set.some((test) => test(c)) !== t.not)) next[i + 1] = 1; }
    reach = next;
  }
  return !!reach[text.length];
}

export function readRules(text) {
  const rules = [];
  text.replace(/^\uFEFF/, "").split(/\r?\n/).forEach((source, i) => {
    let pattern = source.replace(/(\\.)|\s+$/g, (whole, kept) => kept ?? "");
    if (!pattern || pattern.startsWith("#")) return;
    const not = pattern.startsWith("!");
    if (not) pattern = pattern.slice(1);
    const folder = pattern.endsWith("/");
    if (folder) pattern = pattern.slice(0, -1);
    const whole = pattern.includes("/"), list = tokens(pattern.replace(/^\//, ""));
    if (list?.length) rules.push({ line: i + 1, source, not, folder, whole, list });
  });
  return rules;
}

// Returns the rule that decides, which may be a "!" rule, or undefined.
export function decide(rules, path) {
  const isFolder = path.endsWith("/"), parts = path.replace(/^\.?\/+|\/+$/g, "").split("/");
  let found;
  for (let i = 1; i <= parts.length; i++) {
    const here = parts.slice(0, i).join("/"), folder = i < parts.length || isFolder;
    found = rules.findLast((rule) => (!rule.folder || folder) && matches(rule.list, rule.whole ? here : parts[i - 1]));
    if (found && !found.not) return found; // Nothing inside an ignored folder can come back.
  }
  return found;
}

export default {
  name: { en: "gitignore tester", es: "Probar un .gitignore" },
  about: { en: "See which files a .gitignore leaves out, and which rule does it", es: "Mira qué archivos excluye un .gitignore y qué regla lo hace" },
  category: "text",
  fields: [
    { id: "rules", type: "textarea", label: { en: ".gitignore", es: ".gitignore" }, example: "node_modules/\n*.log\n!important.log\n/build\ndocs/**/*.pdf" },
    { id: "paths", type: "textarea", label: { en: "Paths, one per line (folders end in /)", es: "Rutas, una por línea (las carpetas acaban en /)" }, example: "src/app.js\nnode_modules/a/index.js\ndebug.log\nimportant.log\nbuild/\nsrc/build/x.js\ndocs/2026/may/report.pdf" },
  ],
  run({ rules, paths }, lang) {
    const list = readRules(rules), files = paths.split(/\r?\n/).filter((path) => path.trim());
    if (!files.length) throw fail("Type at least one path.", "Escribe al menos una ruta.");
    const word = lang === "es" ? "línea" : "line", ignored = [], kept = [];
    for (const path of files) {
      const rule = decide(list, path), why = rule ? `  ← ${word} ${rule.line}: ${rule.source}` : "";
      (rule && !rule.not ? ignored : kept).push(path + why);
    }
    return [
      { label: { en: `Ignored: ${ignored.length}`, es: `Ignoradas: ${ignored.length}` }, value: ignored.join("\n") },
      { label: { en: `Not ignored: ${kept.length}`, es: `No ignoradas: ${kept.length}` }, value: kept.join("\n") },
    ].filter((part) => part.value);
  },
};
