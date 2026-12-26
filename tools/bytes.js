// Conversions between bytes and text shared by several tools.
export const utf8 = (text) => new TextEncoder().encode(text);
export const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
export function toBase64(bytes) {
  // In pieces of whole groups of three bytes, so that a file of several megabytes does not take long.
  let text = "";
  for (let i = 0; i < bytes.length; i += 24576) text += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)));
  return text;
}
// Also reads the URL variant and ignores white space. Throws if the text is not Base64.
export function fromBase64(text) {
  const raw = atob(text.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/")), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
