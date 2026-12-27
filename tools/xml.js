import { parseXml } from "./xml-parse.js";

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
    const linesBefore = /^\s*/.exec(text)[0].split("\n").length - 1;
    const size = Number(indent);
    const lines = parseXml(source, linesBefore).children.flatMap((child) => write(child, source, size));
    return lines.join(size ? "\n" : "");
  },
};
