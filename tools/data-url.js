import { fromBase64, toHex, utf8 } from "./bytes.js";
import { fail } from "./fail.js";
import { extension, sniff } from "./file-type.js";
import { picture } from "./picture.js";

const MOST_TEXT = 100000;
const MOST_BYTES = 256;
const PERCENT = 37;

// It may come from HTML, as in src="data:...", or from CSS, as in url("data:...") or url(data:...).
const AROUND = [
  /\b(?:src|href)\s*=\s*(["'])(?<url>data:[^]*?)\1/i,
  /\burl\(\s*(["'])(?<url>data:[^]*?)\1\s*\)/i,
  /\burl\(\s*(?<url>data:[^)]*)\)/i,
];

function findUrl(text) {
  const match = AROUND.map((pattern) => pattern.exec(text)).find(Boolean);
  const url = match ? match.groups.url : text;
  return url.trim().replace(/^(["'])([^]*)\1$/, "$2");
}

// Turns %41 into the byte 0x41.
function decodePercents(source) {
  const bytes = new Uint8Array(source.length);
  let size = 0;
  for (let i = 0; i < source.length; i++) {
    const hasCode = source[i] === PERCENT && i + 2 < source.length;
    const code = hasCode ? String.fromCharCode(source[i + 1], source[i + 2]) : "";
    if (/^[\da-f]{2}$/i.test(code)) {
      bytes[size++] = parseInt(code, 16);
      i += 2;
    } else {
      bytes[size++] = source[i];
    }
  }
  return bytes.subarray(0, size);
}

// Returns the bytes of a data: address, the type it says and whether it is Base64.
function readUrl(url) {
  const comma = url.indexOf(",");
  if (comma < 0) throw fail("The comma before the content is missing.", "Falta la coma antes del contenido.");
  const head = url.slice("data:".length, comma);
  const isBase64 = /;\s*base64\s*$/i.test(head);
  const type = head.replace(/;\s*base64\s*$/i, "").trim();
  // Browsers drop what follows # and the line breaks.
  const body = url
    .slice(comma + 1)
    .replace(/#[^]*$/, "")
    .replace(/[\t\n\r]/g, "");
  const bytes = decodePercents(utf8(body));
  if (!isBase64) return { bytes, type, isBase64 };
  try {
    return { bytes: fromBase64(new TextDecoder().decode(bytes)), type, isBase64 };
  } catch {
    throw fail("The content is not valid Base64.", "El contenido no es Base64 válido.");
  }
}

function readBase64(text) {
  try {
    return fromBase64(text);
  } catch {
    throw fail(
      "This is neither Base64 nor an address that starts with data:",
      "Esto no es Base64 ni una dirección que empiece por data:",
    );
  }
}

// Returns null if the bytes are not text.
function readText(bytes) {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return /[\0-\x08\x0e-\x1f]/.test(text) ? null : text;
  } catch {
    return null;
  }
}

// Without a type, the standard says plain text in ASCII.
function completeType(type) {
  if (!type) return "text/plain;charset=US-ASCII";
  return type.startsWith(";") ? `text/plain${type}` : type;
}

function describeContent(bytes, text, lang) {
  if (text === null) {
    const start = toHex(bytes.subarray(0, MOST_BYTES)).replace(/..(?=.)/g, "$& ");
    return {
      label: { en: "First bytes", es: "Primeros bytes" },
      value: bytes.length > MOST_BYTES ? `${start} …` : start,
    };
  }
  const shown = text.length > MOST_TEXT ? `${text.slice(0, MOST_TEXT)}…` : text;
  return {
    label: { en: "Content", es: "Contenido" },
    value: shown || { en: "(empty)", es: "(vacío)" }[lang],
  };
}

const writeBytes = (count) => `${count} ${count === 1 ? "byte" : "bytes"}`;

export default {
  name: { en: "Base64 to image or file", es: "Base64 a imagen o archivo" },
  about: {
    en: "See and download what is inside a Base64 text or a data: address, with its type and size",
    es: "Mira y descarga lo que hay dentro de un texto en Base64 o una dirección data:, con su tipo y tamaño",
  },
  category: "images",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Base64 or data URL", es: "Base64 o URL data:" },
      example:
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96' viewBox='0 0 8 " +
        "8'%3E%3Ccircle cx='4' cy='4' r='3' fill='%23b3401f'/%3E%3C/svg%3E",
    },
  ],

  run({ text }, lang) {
    const url = findUrl(text);
    const isUrl = /^data:/i.test(url);
    const { bytes, type, isBase64 } = isUrl ? readUrl(url) : { bytes: readBase64(url), isBase64: true };
    const content = readText(bytes);
    const found = sniff(bytes);
    const guessed = found || (content === null ? "application/octet-stream" : "text/plain");
    const said = isUrl ? completeType(type) : guessed;
    const isWrong = found && !said.toLowerCase().startsWith(found);
    const real = found || said;

    const isImage = real.startsWith("image/");
    const blob = new Blob([bytes], { type: real });
    const file = `file.${extension(real)}`;
    const download = bytes.length ? { blob, file } : {};
    const results = [
      {
        label: { en: "Type", es: "Tipo" },
        value: isWrong
          ? { en: `${said}, but the content is ${found}`, es: `${said}, pero el contenido es ${found}` }[lang]
          : said,
      },
      {
        label: { en: "Written as", es: "Escrito como" },
        value: isBase64 ? "Base64" : { en: "Text with % codes", es: "Texto con códigos %" }[lang],
      },
      { label: { en: "Size of the content", es: "Tamaño del contenido" }, value: writeBytes(bytes.length) },
      {
        label: isUrl
          ? { en: "Size of the address", es: "Tamaño de la dirección" }
          : { en: "Size of the Base64", es: "Tamaño del Base64" },
        value: writeBytes(utf8(url).length),
      },
      { ...describeContent(bytes, content, lang), ...(isImage ? {} : download) },
    ];
    if (isImage) {
      results.unshift({
        label: { en: "Image", es: "Imagen" },
        value: file,
        ...download,
        preview: () => picture(blob, { en: "The image", es: "La imagen" }[lang]),
      });
    }
    return results;
  },
};
