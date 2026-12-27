// Windows and PowerShell write each letter in two bytes (UTF-16). Read as UTF-8, their texts look right, but there is an
// invisible character after each letter.

const CONTROL = /[\0-\x08\x0e-\x1f]/;

// Which of the two bytes of a letter goes first, or null if they do not look like letters of two bytes.
function findOrder(bytes) {
  if (bytes.length < 4 || bytes.length % 2) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  // Without a mark, the letters of most languages of Europe have a zero in one of the bytes.
  const zeros = [0, 0];
  bytes.forEach((byte, i) => {
    if (!byte) zeros[i % 2]++;
  });
  const enough = (bytes.length / 2) * 0.75; // An emoji or a curly quote has none.
  if (zeros[1] >= enough) return "utf-16le";
  return zeros[0] >= enough ? "utf-16be" : null;
}

// Returns null if the bytes are not a text in UTF-16.
export function readUtf16(bytes) {
  const order = findOrder(bytes);
  if (!order) return null;
  try {
    const text = new TextDecoder(order, { fatal: true }).decode(bytes);
    return CONTROL.test(text) ? null : text;
  } catch {
    return null;
  }
}

export const IN_UTF16 = { en: "Text, in UTF-16", es: "Texto, en UTF-16" };
