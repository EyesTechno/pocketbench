import { utf8 } from "./bytes.js";

const SHIFTS = [[7, 12, 17, 22], [5, 9, 14, 20], [4, 11, 16, 23], [6, 10, 15, 21]];
const SINES = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));

function md5(bytes) {
  const size = ((bytes.length + 8) >> 6) + 1, words = new DataView(new ArrayBuffer(size * 64));
  new Uint8Array(words.buffer).set(bytes);
  words.setUint8(bytes.length, 128);
  words.setBigUint64(size * 64 - 8, BigInt(bytes.length) * 8n, true);
  const state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let block = 0; block < size * 64; block += 64) {
    let [a, b, c, d] = state;
    for (let i = 0; i < 64; i++) {
      const round = i >> 4;
      const mix = round === 0 ? (b & c) | (~b & d) : round === 1 ? (d & b) | (~d & c) : round === 2 ? b ^ c ^ d : c ^ (b | ~d);
      const word = [i, 5 * i + 1, 3 * i + 5, 7 * i][round] % 16, sum = (a + mix + SINES[i] + words.getUint32(block + word * 4, true)) | 0, turn = SHIFTS[round][i % 4];
      [a, d, c, b] = [d, c, b, (b + ((sum << turn) | (sum >>> (32 - turn)))) | 0];
    }
    [a, b, c, d].forEach((v, i) => { state[i] = (state[i] + v) | 0; });
  }
  const out = new DataView(new ArrayBuffer(16));
  state.forEach((v, i) => out.setInt32(i * 4, v, true));
  return Array.from(new Uint8Array(out.buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n; });
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const b of bytes) crc = (crc >>> 8) ^ TABLE[(crc ^ b) & 255];
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0");
}

export default {
  name: { en: "MD5 and CRC-32", es: "MD5 y CRC-32" },
  about: { en: "Checksums of a text, to compare files and cache keys", es: "Sumas de comprobación de un texto, para comparar archivos y claves de caché" },
  category: "security",
  fields: [{ id: "text", type: "textarea", label: { en: "Text", es: "Texto" }, example: "Hello, world" }],
  run({ text }, lang) {
    const bytes = utf8(text);
    return [
      { label: { en: "MD5", es: "MD5" }, value: md5(bytes) },
      { label: { en: "CRC-32", es: "CRC-32" }, value: crc32(bytes) },
      { label: { en: "Keep in mind", es: "Ten en cuenta" }, value: { en: "They find accidental changes only. For passwords or signatures they are not safe: use SHA-256 to protect against tampering.", es: "Solo detectan cambios accidentales. No son seguros para contraseñas ni firmas: usa SHA-256 para protegerte de manipulaciones." }[lang] },
    ];
  },
};
