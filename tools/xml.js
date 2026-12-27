import { fail } from "./fail.js";

const NAME = "[\\p{L}_:][\\p{L}\\p{M}\\p{N}_:.·-]*";
const REFERENCE = new RegExp(`&(?:#(\\d+);|#x([\\da-fA-F]+);|(${NAME});)?`, "gu");
const KNOWN = ["amp", "lt", "gt", "quot", "apos"];
const CONTROL = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/u;

const VALUE = `"[^"<]*"|'[^'<]*'`;
const QUOTED = `"[^"]*"|'[^']*'`;

// Inside a DOCTYPE, a comment or an instruction can have an apostrophe alone.
const NOTE = "<!--(?:(?!-->)[^])*-->|<\\?(?:(?!\\?>)[^])*\\?>";

// <?xml version="1.0" encoding="utf-8" standalone="yes"?>
const VERSION = /\s+version\s*=\s*(?:"1\.\d+"|'1\.\d+')/.source;
const ENCODING = /\s+encoding\s*=\s*(?:"[A-Za-z][\w.-]*"|'[A-Za-z][\w.-]*')/.source;
const STANDALONE = /\s+standalone\s*=\s*(?:"(?:yes|no)"|'(?:yes|no)')/.source;
const DECLARATION = new RegExp(`^<\\?xml${VERSION}(?:${ENCODING})?(?:${STANDALONE})?\\s*\\?>$`);

const TOKEN = new RegExp(
  [
    "<!--([^]*?)-->",
    "<!\\[CDATA\\[[^]*?\\]\\]>",
    "<\\?[^]*?\\?>",
    // A DOCTYPE can have definitions in brackets.
    `<!DOCTYPE(?:[^\\[>"']|${QUOTED})*(?:\\[(?:${NOTE}|(?!<!--|<\\?)[^\\]"']|${QUOTED})*\\]\\s*)?>`,
    `</(${NAME})\\s*>`,
    `<(${NAME})((?:\\s+${NAME}\\s*=\\s*(?:${VALUE}))*)\\s*(/?)>`,
    "[^<]+",
  ].join("|"),
  "uy",
);

// Whether &#...; or &name; means something. `names` are the known ones, or nothing if the document defines its own.
function isKnown({ decimal, hex, name }, names) {
  if (name) return !names || names.includes(name);
  if (!decimal && !hex) return false;
  const code = decimal ? Number(decimal) : parseInt(hex, 16);
  return code <= 0x10ffff && !CONTROL.test(String.fromCodePoint(code));
}

// Returns the document as a tree. Each node keeps its source text. `before` is how many lines go before it.
function parse(text, before) {
  const root = { name: null, children: [] };
  const open = [root];
  let names = KNOWN;

  const lineOf = (at) => before + text.slice(0, at).split("\n").length;
  const wrong = (at, en, es) => fail(`Line ${lineOf(at)}: ${en}`, `Línea ${lineOf(at)}: ${es}`);

  function checkCharacters() {
    const at = text.search(CONTROL);
    if (at < 0) return;
    const code = text.charCodeAt(at).toString(16).toUpperCase().padStart(4, "0");
    throw wrong(at, `XML does not allow the character U+${code}.`, `XML no admite el carácter U+${code}.`);
  }

  function checkReferences(part, start) {
    for (const [written, decimal, hex, name] of part.matchAll(REFERENCE)) {
      if (isKnown({ decimal, hex, name }, names)) continue;
      const at = start + part.indexOf(written);
      if (written === "&") throw wrong(at, "write & as &amp;", "escribe & como &amp;");
      throw wrong(at, `XML does not know ${written}`, `XML no conoce ${written}`);
    }
  }

  function closeTag(name, at, end) {
    const node = open.at(-1);
    if (!node.name) throw wrong(at, `</${name}> was never opened.`, `</${name}> no se había abierto.`);
    if (node.name !== name) {
      const line = lineOf(node.at);
      throw wrong(
        at,
        `</${name}> closes <${node.name}>, opened on line ${line}.`,
        `</${name}> cierra <${node.name}>, abierta en la línea ${line}.`,
      );
    }
    node.end = end;
    open.pop();
  }

  function openTag({ name, attributes, isEmpty }, at, end) {
    checkReferences(attributes, at);
    const pairs = [...attributes.matchAll(/([^\s=]+)\s*=\s*("[^"]*"|'[^']*')/g)];
    const seen = new Set();
    for (const [, key] of pairs) {
      if (seen.has(key)) {
        throw wrong(at, `<${name}> has the attribute ${key} twice.`, `<${name}> tiene dos veces el atributo ${key}.`);
      }
      seen.add(key);
    }
    const tag = { name, at, end, attributes: pairs.map(([, key, value]) => `${key}=${value}`), children: [] };
    open.at(-1).children.push(tag);
    if (!isEmpty) open.push(tag);
  }

  // The declaration, which looks like an instruction, and the DOCTYPE have their own place.
  function checkPlace(source, at) {
    if (/^<\?xml\s/.test(source)) {
      if (at > 0) {
        throw wrong(at, "<?xml ... ?> can only be at the very start.", "<?xml ... ?> solo puede ir al principio.");
      }
      if (!DECLARATION.test(source)) {
        throw wrong(at, `this declaration is not valid: ${source}`, `esta declaración no es válida: ${source}`);
      }
    }
    if (source.startsWith("<!DOCTYPE") && (open.length > 1 || root.children.some((child) => child.name))) {
      throw wrong(at, "the DOCTYPE goes before the main element.", "el DOCTYPE va antes del elemento principal.");
    }
  }

  // Text, a comment or an instruction.
  function addOther(source, comment, at) {
    checkPlace(source, at);
    // A DOCTYPE can define more names for characters, here or in another file.
    if (source.startsWith("<!DOCTYPE")) names = null;
    if (comment !== undefined && /--|-$/.test(comment)) {
      throw wrong(at, "a comment cannot contain --", "un comentario no puede contener --");
    }
    const isText = source[0] !== "<";
    if (isText) {
      checkReferences(source, at);
      const end = source.indexOf("]]>");
      if (end >= 0) throw wrong(at + end, "write ]]> as ]]&gt;", "escribe ]]> como ]]&gt;");
    }
    open.at(-1).children.push({ source, blank: !source.trim(), text: isText || source.startsWith("<![") });
  }

  checkCharacters();
  TOKEN.lastIndex = 0;
  let at = 0;
  while (at < text.length) {
    const match = TOKEN.exec(text);
    if (!match) {
      const seen = text.slice(at, at + 30).split("\n")[0];
      throw wrong(at, `this tag is not valid: ${seen}`, `esta etiqueta no es válida: ${seen}`);
    }
    const [source, comment, closed, name, attributes, slash] = match;
    const end = TOKEN.lastIndex;
    if (closed) closeTag(closed, at, end);
    else if (name) openTag({ name, attributes, isEmpty: !!slash }, at, end);
    else addOther(source, comment, at);
    at = end;
  }
  const last = open.at(-1);
  if (last.name) {
    const line = lineOf(last.at);
    throw fail(
      `<${last.name}>, opened on line ${line}, never closes.`,
      `<${last.name}>, abierta en la línea ${line}, no se cierra.`,
    );
  }
  const tags = root.children.filter((child) => child.name);
  if (tags.length !== 1 || root.children.some((child) => child.text && !child.blank)) {
    throw fail(
      "XML needs one main element, with nothing outside it.",
      "Un XML necesita un único elemento principal, sin nada fuera.",
    );
  }
  return root;
}

const OPENING_TAG = /^<(?:[^"'>]|"[^"]*"|'[^']*')*/;

// The lines of a node and of what it has inside.
function write(node, source, size, depth = 0) {
  const pad = " ".repeat(size * depth);
  if (!node.name) return node.blank ? [] : [pad + node.source.trim()];
  const tag = `<${[node.name, ...node.attributes].join(" ")}`;
  if (!node.children.length) return [`${pad}${tag}/>`];

  const children = node.children.filter((child) => !child.blank);
  // Spaces next to text can matter, so an element with text keeps its content untouched.
  const keepsSpaces = node.attributes.some((attribute) => /^xml:space=.preserve/.test(attribute));
  if (!children.length || children.some((child) => child.text) || keepsSpaces) {
    return [pad + tag + source.slice(node.at, node.end).replace(OPENING_TAG, "")];
  }
  const inside = children.flatMap((child) => write(child, source, size, depth + 1));
  return [`${pad}${tag}>`, ...inside, `${pad}</${node.name}>`];
}

export default {
  name: { en: "XML formatter", es: "Formatear XML" },
  about: {
    en: "Check XML and make it readable or compact",
    es: "Comprueba un XML y hazlo legible o compacto",
  },
  category: "data",
  file: "data.xml",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "XML", es: "XML" },
      example:
        '<?xml version="1.0"?><library><book id="1"><title>Emma</title><note>A <b>great</b> ' +
        'read</note></book><book id="2"/></library>',
    },
    {
      id: "indent",
      type: "select",
      label: { en: "Style", es: "Estilo" },
      options: {
        2: { en: "2 spaces", es: "2 espacios" },
        4: { en: "4 spaces", es: "4 espacios" },
        0: { en: "Compact", es: "Compacto" },
      },
      value: "2",
    },
  ],

  run({ text, indent }) {
    const source = text.replace(/^\uFEFF/, "").trim();
    const before = /^\s*/.exec(text)[0].split("\n").length - 1;
    const size = Number(indent);
    const lines = parse(source, before).children.flatMap((child) => write(child, source, size));
    return lines.join(size ? "\n" : "");
  },
};
