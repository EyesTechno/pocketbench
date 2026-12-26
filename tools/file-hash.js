import { digest, readBytes, toHex } from "./bytes.js";
import { fail } from "./fail.js";
import { hashInPieces } from "./rolling.js";
import { same } from "./texts.js";

export const WORKER = "./file-hash-worker.js";
const LENGTHS = { "SHA-256": 64, "SHA-512": 128, "SHA-384": 96, "SHA-1": 40, MD5: 32, "CRC-32": 8 };
// The browser needs the whole file in memory for the SHA family.
const LIMIT = 2 ** 30;

const unreadable = () =>
  fail(
    "The file could not be read. It may have changed or be too large for this device.",
    "No se pudo leer el archivo. Puede haber cambiado o ser demasiado grande para este dispositivo.",
  );

// Hashes of each file, so that typing the expected one does not read it again.
const done = new WeakMap();
let stop = () => {};

function inWorker(file, algorithm) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(WORKER, import.meta.url), { type: "module" });
    stop = () => {
      worker.terminate();
      reject(new Error("Replaced by a newer run"));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(unreadable());
    };
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.result) resolve(data.result);
      else reject(unreadable());
    };
    worker.postMessage({ file, algorithm });
  });
}

async function hashFile(file, algorithm) {
  if (algorithm === "MD5" || algorithm === "CRC-32") {
    return typeof Worker === "undefined" ? hashInPieces(file, algorithm) : inWorker(file, algorithm);
  }
  if (file.size > LIMIT) {
    throw fail(
      "SHA works here with files up to 1 GB. MD5 and CRC-32 take any size.",
      "Aquí SHA admite archivos de hasta 1 GB. MD5 y CRC-32 admiten cualquier tamaño.",
    );
  }
  try {
    return toHex(await digest(algorithm, await readBytes(file)));
  } catch {
    throw unreadable();
  }
}

// Reads the hash without asking for it again if this file had one already.
async function hashOf(file, algorithm) {
  if (!done.has(file)) done.set(file, {});
  const hashes = done.get(file);
  hashes[algorithm] ??= await hashFile(file, algorithm);
  return hashes[algorithm];
}

// Accepts a whole line of sha256sum: "hash  name", or "sha256:hash".
function readExpected(text) {
  const [hash] = text
    .trim()
    .replace(/^(sha-?\d+|md5|crc-?32)\s*[:=]\s*/i, "")
    .split(/\s+/);
  return hash.toLowerCase();
}

function compare(expected, value, algorithm) {
  const like = Object.keys(LENGTHS).find((name) => LENGTHS[name] === expected.length);
  if (!/^[\da-f]+$/.test(expected) || !like) {
    throw fail("The expected hash is not a hash in hexadecimal.", "El hash esperado no es un hash en hexadecimal.");
  }
  if (like !== algorithm) {
    throw fail(
      `The expected hash looks like ${like}. Choose it above.`,
      `El hash esperado parece ${like}. Elígelo arriba.`,
    );
  }
  if (expected === value) {
    return { en: "They match: the file is the expected one.", es: "Coinciden: el archivo es el esperado." };
  }
  return {
    en: "They do NOT match: the file is different or damaged.",
    es: "NO coinciden: el archivo es otro o está dañado.",
  };
}

export default {
  name: { en: "File hash", es: "Hash de un archivo" },
  about: {
    en: "SHA-256, SHA-512, MD5 and other checksums of a file, to check a download",
    es: "SHA-256, SHA-512, MD5 y otras sumas de comprobación de un archivo, para comprobar una descarga",
  },
  category: "security",
  fields: [
    {
      id: "file",
      type: "file",
      label: { en: "File (it stays on your device)", es: "Archivo (no sale de tu dispositivo)" },
    },
    {
      id: "algorithm",
      type: "select",
      label: { en: "Hash", es: "Hash" },
      options: Object.fromEntries(Object.keys(LENGTHS).map((name) => [name, same(name)])),
    },
    {
      id: "expected",
      type: "text",
      label: { en: "Expected hash (optional)", es: "Hash esperado (opcional)" },
    },
  ],

  async run({ file, algorithm, expected }, lang = "en") {
    stop();
    if (!file) throw fail("Choose a file.", "Elige un archivo.");
    const value = await hashOf(file, algorithm);
    const results = [
      { label: same(algorithm), value },
      { label: { en: "Size", es: "Tamaño" }, value: `${new Intl.NumberFormat(lang).format(file.size)} bytes` },
    ];
    const other = readExpected(expected);
    if (other) {
      const answer = compare(other, value, algorithm);
      results.unshift({ label: { en: "Comparison", es: "Comparación" }, value: answer[lang] });
    }
    return results;
  },
};
