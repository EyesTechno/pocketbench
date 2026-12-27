// Compresses and decompresses with what the browser has: https://compression.spec.whatwg.org/
import { fromBase64, readBytes, toBase64, toHex, utf8 } from "./bytes.js";
import { fail } from "./fail.js";
import { extension, sniff } from "./file-type.js";

// A small file can grow a thousand times, and would fill the memory.
const MOST_BYTES = 512 * 2 ** 20;
// More than this is only to download.
const MOST_TEXT = 2 * 2 ** 20;
const MOST_SHOWN = 100000; // Characters.
const FIRST_BYTES = 64;

const EXTENSIONS = { gzip: "gz", deflate: "zlib", "deflate-raw": "deflate" };
const TYPES = { gzip: "application/gzip", deflate: "application/zlib", "deflate-raw": "application/zlib" };
const NAMES = {
  gzip: { en: "gzip", es: "gzip" },
  deflate: { en: "deflate (zlib)", es: "deflate (zlib)" },
  "deflate-raw": { en: "deflate, without zlib", es: "deflate, sin zlib" },
};

// Formats that are often taken for gzip, by their first bytes.
const OTHERS = [
  ["504b0304", "ZIP"],
  ["28b52ffd", "Zstandard"],
  ["425a68", "bzip2"],
  ["fd377a585a00", "xz"],
  ["377abcaf271c", "7z"],
];

let running = new AbortController();

// The browser may take seconds with a large file, and a newer run does not wait for one that nobody needs.
function replaceRunning() {
  running.abort();
  running = new AbortController();
  return running.signal;
}

const tooLarge = () =>
  fail("The result is larger than 512 MB, the limit here.", "El resultado ocupa más de 512 MB, el límite aquí.");

const unreadable = () =>
  fail("The file could not be read. It may have changed.", "No se pudo leer el archivo. Puede haber cambiado.");

const signalFor = (blob) => (blob instanceof File ? replaceRunning() : undefined);

// Passes a blob through a stream and returns the blob that comes out.
async function pass(blob, stream, signal, mostBytes = MOST_BYTES) {
  const pieces = [];
  let size = 0;
  const reader = blob.stream().pipeThrough(stream, { signal }).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(pieces);
    size += value.length;
    if (size > mostBytes) {
      reader.cancel().catch(() => {});
      throw tooLarge();
    }
    pieces.push(value);
  }
}

function writeSizes(before, after, lang) {
  const number = new Intl.NumberFormat(lang);
  const percent = new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 1 });
  const change = before ? after / before - 1 : 0;
  const more = { en: "more", es: "más" };
  const less = { en: "less", es: "menos" };
  const words = change > 0 ? more : less;
  return `${number.format(before)} → ${number.format(after)} bytes (${percent.format(Math.abs(change))} ${words[lang]})`;
}

const sizesPart = (before, after, lang) => ({
  label: { en: "Size", es: "Tamaño" },
  value: writeSizes(before, after, lang),
});

export async function compress({ file, text, format }, lang) {
  const source = file || new Blob([text]);
  let result;
  try {
    result = await pass(source, new CompressionStream(format), signalFor(source));
  } catch (error) {
    throw error.text ? error : unreadable();
  }
  const name = `${file ? file.name : "text.txt"}.${EXTENSIONS[format]}`;
  const content = file
    ? { label: { en: "File", es: "Archivo" }, value: name, blob: new Blob([result], { type: TYPES[format] }) }
    : { label: { en: "In Base64", es: "En Base64" }, value: toBase64(await readBytes(result)), blob: result };
  return [sizesPart(source.size, result.size, lang), { ...content, file: name }];
}

// Reads 1f8b08, "1f 8b 08", 0x1f8b08 or \x1f\x8b\x08, or Base64, alone or in a data: address.
function readTyped(text) {
  const hex = text.replace(/0x|\\x|[\s,:]/gi, "");
  if (/^([\da-f]{2})+$/i.test(hex)) return Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16));
  try {
    return fromBase64(text.trim().replace(/^data:[^,]*;base64,/i, ""));
  } catch {
    throw fail("This is neither Base64 nor hexadecimal.", "Esto no es Base64 ni hexadecimal.");
  }
}

// gzip starts with two fixed bytes, and zlib with two that together are a multiple of 31.
function findFormat([first, second]) {
  if (first === 0x1f && second === 0x8b) return "gzip";
  const isZlib = (first & 15) === 8 && first >> 4 <= 7 && (first * 256 + second) % 31 === 0;
  return isZlib ? "deflate" : "deflate-raw";
}

// Browsers refuse a gzip made of several parts, one after another, which other programs read as one.
async function openGzipParts(blob, signal) {
  const { splitGzip } = await import("./gzip-parts.js");
  const results = [];
  let size = 0;
  for (const part of splitGzip(await readBytes(blob))) {
    const stream = new DecompressionStream("gzip");
    const result = await pass(new Blob([part]), stream, signal, MOST_BYTES - size);
    results.push(result);
    size += result.size;
  }
  return new Blob(results);
}

async function openAs(format, blob) {
  const signal = signalFor(blob);
  try {
    return await pass(blob, new DecompressionStream(format), signal);
  } catch (error) {
    if (error.text || signal?.aborted || format !== "gzip") throw error;
    return openGzipParts(blob, signal);
  }
}

async function decompress(blob) {
  const start = await readBytes(blob.slice(0, 8)).catch(() => {
    throw unreadable();
  });
  const [, other] = OTHERS.find(([mark]) => toHex(start).startsWith(mark)) ?? [];
  if (other) throw fail(`This is ${other}, not gzip or deflate.`, `Esto es ${other}, no gzip ni deflate.`);
  const format = findFormat(start);
  try {
    return { format, result: await openAs(format, blob) };
  } catch (error) {
    if (error.text) throw error;
    if (format === "deflate-raw") throw fail("This is not gzip or deflate.", "Esto no es gzip ni deflate.");
    throw fail(
      `This ${format === "gzip" ? "gzip" : "zlib"} is damaged or cut, or has something else after its end.`,
      `Este ${format === "gzip" ? "gzip" : "zlib"} está dañado o cortado, o tiene algo más después de su final.`,
    );
  }
}

// Returns undefined if the bytes are not text.
function readText(bytes) {
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    return /[\0-\x08\x0e-\x1a\x1c-\x1f]/.test(text) ? undefined : text;
  } catch {
    // Not UTF-8.
  }
}

// "a.txt.gz" was "a.txt", and "a.tgz" was "a.tar".
function nameOf(file, start, isText) {
  const name = file ? file.name : "";
  if (/\.tgz$/i.test(name)) return name.replace(/\.tgz$/i, ".tar");
  if (/.\.(gz|gzip|zlib|deflate|z)$/i.test(name)) return name.replace(/\.[^.]+$/, "");
  return `${name || "file"}.${isText ? "txt" : extension(sniff(start) ?? "")}`;
}

async function describeContent(result, file, lang) {
  const start = await readBytes(result.slice(0, 4096));
  const text = result.size > MOST_TEXT ? undefined : readText(await readBytes(result));
  const name = nameOf(file, start, text !== undefined);
  const download = { blob: result, file: name };
  if (text !== undefined) {
    const label = { en: "Content", es: "Contenido" };
    const show = text.length > MOST_SHOWN ? `${text.slice(0, MOST_SHOWN)}…` : undefined;
    return { label, value: text || { en: "(empty)", es: "(vacío)" }[lang], show, ...download };
  }
  if (result.size > MOST_TEXT) {
    const value = { en: `${name}: too long to show here`, es: `${name}: demasiado largo para verlo aquí` };
    return { label: { en: "Content", es: "Contenido" }, value: value[lang], ...download };
  }
  const bytes = toHex(start.subarray(0, FIRST_BYTES)).replace(/..(?=.)/g, "$& ");
  const value = start.length > FIRST_BYTES ? `${bytes} …` : bytes;
  return { label: { en: "First bytes", es: "Primeros bytes" }, value, ...download };
}

export async function open({ file, text }, lang) {
  const source = file || new Blob([readTyped(text)]);
  const { format, result } = await decompress(source);
  return [
    await describeContent(result, file, lang),
    { label: { en: "Format", es: "Formato" }, value: NAMES[format][lang] },
    sizesPart(source.size, result.size, lang),
  ];
}
