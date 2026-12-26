import { fail } from "./fail.js";

const NAME = "[\\p{L}_:][\\p{L}\\p{M}\\p{N}_:.·-]*";
const REFERENCE = new RegExp(`&(?:#(\\d+);|#x([\\da-fA-F]+);|(${NAME});)?`, "gu"), KNOWN = ["amp", "lt", "gt", "quot", "apos"];
const CONTROL = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/u;
const TOKEN = new RegExp(`<!--([^]*?)-->|<!\\[CDATA\\[[^]*?\\]\\]>|<\\?[^]*?\\?>|<!DOCTYPE(?:[^\\[>"']|"[^"]*"|'[^']*')*(?:\\[(?:[^\\]"']|"[^"]*"|'[^']*')*\\]\\s*)?>|</(${NAME})\\s*>|<(${NAME})((?:\\s+${NAME}\\s*=\\s*(?:"[^"<]*"|'[^'<]*'))*)\\s*(/?)>|[^<]+`, "uy");

// Returns the document as a tree. Each node keeps its source text.
function parse(text) {
  const root = { name: null, children: [] }, open = [root];
  const line = (at) => text.slice(0, at).split("\n").length;
  // A DOCTYPE can define more names for characters, here or in another file.
  let names = KNOWN;
  const check = (part, at) => {
    for (const [all, decimal, hex, name] of part.matchAll(REFERENCE)) {
      const code = decimal ? Number(decimal) : hex ? parseInt(hex, 16) : 0;
      if (name ? !names || names.includes(name) : (decimal || hex) && code <= 0x10ffff && !CONTROL.test(String.fromCodePoint(code))) continue;
      throw all === "&" ? fail(`Line ${line(at + part.indexOf(all))}: write & as &amp;`, `Línea ${line(at + part.indexOf(all))}: escribe & como &amp;`) : fail(`Line ${line(at + part.indexOf(all))}: XML does not know ${all}`, `Línea ${line(at + part.indexOf(all))}: XML no conoce ${all}`);
    }
  };
  const control = text.search(CONTROL);
  if (control >= 0) throw fail(`Line ${line(control)}: XML does not allow the character U+${text.charCodeAt(control).toString(16).toUpperCase().padStart(4, "0")}.`, `Línea ${line(control)}: XML no admite el carácter U+${text.charCodeAt(control).toString(16).toUpperCase().padStart(4, "0")}.`);
  TOKEN.lastIndex = 0;
  for (let at = 0; at < text.length; at = TOKEN.lastIndex) {
    const match = TOKEN.exec(text), node = open.at(-1);
    if (!match) throw fail(`Line ${line(at)}: this tag is not valid: ${text.slice(at, at + 30).split("\n")[0]}`, `Línea ${line(at)}: esta etiqueta no es válida: ${text.slice(at, at + 30).split("\n")[0]}`);
    const [source, comment, close, name, attributes, empty] = match;
    if (close) {
      if (node.name !== close) throw node.name ? fail(`Line ${line(at)}: </${close}> closes <${node.name}>, opened on line ${line(node.at)}.`, `Línea ${line(at)}: </${close}> cierra <${node.name}>, abierta en la línea ${line(node.at)}.`) : fail(`Line ${line(at)}: </${close}> was never opened.`, `Línea ${line(at)}: </${close}> no se había abierto.`);
      node.end = TOKEN.lastIndex; open.pop();
    } else if (name) {
      const tag = { name, at, attributes: [...attributes.matchAll(/([^\s=]+)\s*=\s*("[^"]*"|'[^']*')/g)].map((m) => `${m[1]}=${m[2]}`), children: [], end: TOKEN.lastIndex };
      node.children.push(tag);
      check(attributes, at);
      const seen = new Set();
      for (const attribute of tag.attributes) {
        const key = attribute.slice(0, attribute.indexOf("="));
        if (seen.has(key)) throw fail(`Line ${line(at)}: <${name}> has the attribute ${key} twice.`, `Línea ${line(at)}: <${name}> tiene dos veces el atributo ${key}.`);
        seen.add(key);
      }
      if (!empty) open.push(tag);
    } else {
      if (source.startsWith("<!DOCTYPE")) names = null;
      if (comment !== undefined && /--|-$/.test(comment)) throw fail(`Line ${line(at)}: a comment cannot contain --`, `Línea ${line(at)}: un comentario no puede contener --`);
      if (source[0] !== "<") {
        check(source, at);
        if (source.includes("]]>")) throw fail(`Line ${line(at + source.indexOf("]]>"))}: write ]]> as ]]&gt;`, `Línea ${line(at + source.indexOf("]]>"))}: escribe ]]> como ]]&gt;`);
      }
      node.children.push({ source, blank: !source.trim(), text: source[0] !== "<" || source.startsWith("<![") });
    }
  }
  if (open.length > 1) throw fail(`<${open.at(-1).name}>, opened on line ${line(open.at(-1).at)}, never closes.`, `<${open.at(-1).name}>, abierta en la línea ${line(open.at(-1).at)}, no se cierra.`);
  const tags = root.children.filter((child) => child.name);
  if (tags.length !== 1 || root.children.some((child) => child.text && !child.blank)) throw fail("XML needs one main element, with nothing outside it.", "Un XML necesita un único elemento principal, sin nada fuera.");
  return root;
}

export default {
  name: { en: "XML formatter", es: "Formatear XML" },
  about: { en: "Check XML and make it readable or compact", es: "Comprueba un XML y hazlo legible o compacto" },
  category: "data",
  file: "data.xml",
  fields: [
    { id: "text", type: "textarea", label: { en: "XML", es: "XML" }, example: '<?xml version="1.0"?><library><book id="1"><title>Emma</title><note>A <b>great</b> read</note></book><book id="2"/></library>' },
    { id: "indent", type: "select", label: { en: "Style", es: "Estilo" }, options: { 2: { en: "2 spaces", es: "2 espacios" }, 4: { en: "4 spaces", es: "4 espacios" }, 0: { en: "Compact", es: "Compacto" } }, value: "2" },
  ],
  run({ text, indent }) {
    const source = text.replace(/^\uFEFF/, "").trim(), size = Number(indent), out = [];
    const write = (node, depth) => {
      const pad = " ".repeat(size * depth);
      if (!node.name) { if (!node.blank) out.push(pad + node.source.trim()); return; }
      const tag = `<${[node.name, ...node.attributes].join(" ")}`, children = node.children.filter((child) => !child.blank);
      if (!node.children.length) out.push(`${pad}${tag}/>`);
      // Spaces next to text can matter, so an element with text keeps its content untouched.
      else if (!children.length || children.some((child) => child.text) || node.attributes.some((a) => /^xml:space=.preserve/.test(a))) out.push(pad + tag + source.slice(node.at, node.end).replace(/^<(?:[^"'>]|"[^"]*"|'[^']*')*/, ""));
      else { out.push(`${pad}${tag}>`); for (const child of children) write(child, depth + 1); out.push(`${pad}</${node.name}>`); }
    };
    for (const child of parse(source).children) write(child, 0);
    return out.join(size ? "\n" : "");
  },
};
