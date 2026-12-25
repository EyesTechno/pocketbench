import { fail } from "./fail.js";

const NAME = /^(?:--|-?(?:[a-z_\u0080-\uffff]|\\(?:[\da-f]{1,6}\s?|[^\n])))(?:[\w\u0080-\uffff-]|\\(?:[\da-f]{1,6}\s?|[^\n]))*/i;
const OLD = /^(before|after|first-line|first-letter)$/; // Pseudo-elements that also work with one colon.
const add = (a, b) => a.map((n, i) => n + b[i]);
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const highest = (list) => list.reduce((a, b) => (compare(a, b) >= 0 ? a : b), [0, 0, 0]);

// Reads a list of selectors from `at` to the end or to the ")" that closes it.
function readList(css, at, depth) {
  if (depth > 50) throw fail("Those selectors are nested too deeply.", "Esos selectores están demasiado anidados.");
  const list = [];
  let total = [0, 0, 0], start = at, some = false, joined = true;
  const bad = () => { const near = css.slice(at, at + 20); return near ? fail(`Not a valid selector near "${near}".`, `El selector no es válido cerca de «${near}».`) : fail("The selector is not finished.", "El selector no está terminado."); };
  const name = () => { const m = NAME.exec(css.slice(at, at + 1000)); if (!m) throw bad(); at += m[0].length; return m[0].toLowerCase(); };
  const end = () => { if (!some || !joined) throw bad(); list.push({ text: css.slice(start, at).trim(), value: total }); };
  const count = (value) => { total = add(total, value); some = joined = true; };
  while (at < css.length && css[at] !== ")") {
    const c = css[at];
    if (c === ",") { end(); at++; start = at; total = [0, 0, 0]; some = false; joined = true; }
    else if (/\s/.test(c)) at++;
    else if (/[>+~]/.test(c)) { if (some && !joined) throw bad(); joined = false; at++; }
    else if (c === "#") { at++; const m = /^(?:[\w\u0080-\uffff-]|\\(?:[\da-f]{1,6}\s?|[^\n]))+/i.exec(css.slice(at, at + 1000)); if (!m) throw bad(); at += m[0].length; count([1, 0, 0]); }
    else if (c === ".") { at++; name(); count([0, 1, 0]); }
    else if (c === "*" || c === "&") {
      if (c === "&") throw fail("The weight of & depends on the rule around it. Replace it with that selector inside :is().", "El peso de & depende de la regla que lo rodea. Cámbialo por ese selector dentro de :is().");
      at++; count([0, 0, 0]);
    } else if (c === "[") {
      const m = /^\[(?:"(?:\\[^]|[^"\\])*"|'(?:\\[^]|[^'\\])*'|[^\]"'])+\]/.exec(css.slice(at, at + 5000));
      if (!m) throw bad();
      at += m[0].length; count([0, 1, 0]);
    } else if (c === ":") {
      const element = css[at + 1] === ":"; at += element ? 2 : 1;
      const id = name();
      let inside = [0, 0, 0];
      if (css[at] === "(") {
        at++;
        const of = /^nth-(last-)?child$/.test(id) && /^[^()]*?\sof\s+/i.exec(css.slice(at, at + 200));
        if (of) at += of[0].length;
        if (of || /^(is|not|has|where|matches|-webkit-any|-moz-any|host|host-context|slotted|cue)$/.test(id)) {
          const r = readList(css, at, depth + 1);
          at = r.at; inside = id === "where" ? inside : highest(r.list.map((s) => s.value));
        } else { const close = css.indexOf(")", at); if (close < 0) { at = css.length; throw bad(); } at = close; }
        if (css[at] !== ")") throw bad();
        at++;
      }
      if (element || OLD.test(id)) count(add([0, 0, 1], inside));
      else count(/^(is|not|has|where|matches)$/.test(id) ? inside : add([0, 1, 0], inside));
    } else { name(); if (css[at] === "|" && css[at + 1] !== "=") { at++; if (css[at] === "*") at++; else name(); } count([0, 0, 1]); }
  }
  end();
  return { list, at };
}

export default {
  name: { en: "CSS specificity", es: "Especificidad de CSS" },
  about: { en: "See which selector wins, with :is(), :where(), :not() and :has()", es: "Mira qué selector gana, con :is(), :where(), :not() y :has()" },
  category: "css",
  fields: [{ id: "text", type: "textarea", label: { en: "Selectors, one per line", es: "Selectores, uno por línea" }, example: "#menu a:hover\nnav.main :is(li, .item) a\n:where(#menu) a" }],
  run({ text }) {
    const lines = text.replace(/\/\*[^]*?\*\//g, " ").split(/\n+/).map((s) => s.trim().replace(/[,{]$/, "")).filter(Boolean);
    const all = lines.flatMap((line) => { const { list, at } = readList(line, 0, 0); if (at < line.length) throw fail("There is a closing parenthesis too many.", "Sobra un paréntesis de cierre."); return list; });
    if (!all.length) throw fail("Type a selector.", "Escribe un selector.");
    // Later rules win a tie, so among equals the last one goes first.
    const sorted = all.map((s, i) => ({ ...s, i })).sort((a, b) => compare(b.value, a.value) || b.i - a.i);
    return [{ label: { en: "Strongest first (ids, classes, elements)", es: "De más a menos fuerte (id, clases, elementos)" }, value: sorted.map(({ value, text: s }) => `${`(${value.join(", ")})`.padEnd(11)} ${s}`).join("\n") }];
  },
};
