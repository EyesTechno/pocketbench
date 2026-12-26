// What a file is, from its first bytes: the name and the type that the system gives can be wrong or missing.
const TYPES = {
  "image/png": ["png", "\x89PNG\r\n\x1a\n"],
  "image/jpeg": ["jpg", "\xff\xd8\xff"],
  "image/gif": ["gif", "GIF8"],
  "image/bmp": ["bmp", "BM"],
  "image/x-icon": ["ico", "\0\0\x01\0"],
  "image/webp": ["webp", "RIFF....WEBP"],
  "image/avif": ["avif", "....ftypavif"],
  "image/heic": ["heic", "....ftyphei"],
  "image/tiff": ["tif", "II*\0", "MM\0*"],
  "image/svg+xml": ["svg"],
  "font/woff2": ["woff2", "wOF2"],
  "font/woff": ["woff", "wOFF"],
  "font/otf": ["otf", "OTTO"],
  "font/ttf": ["ttf", "\0\x01\0\0"],
  "application/pdf": ["pdf", "%PDF-"],
  "application/zip": ["zip", "PK\x03\x04"],
  "application/gzip": ["gz", "\x1f\x8b\x08"],
  "application/wasm": ["wasm", "\0asm"],
  "audio/mpeg": ["mp3", "ID3"],
  "audio/ogg": ["ogg", "OggS"],
  "audio/wav": ["wav", "RIFF....WAVE"],
  "video/mp4": ["mp4", "....ftyp"],
  "video/webm": ["webm", "\x1aE\xdf\xa3"],
  "text/plain": ["txt"],
  "text/html": ["html"],
  "text/css": ["css"],
  "text/javascript": ["js"],
  "application/json": ["json"],
  "text/csv": ["csv"],
  "application/xml": ["xml"],
};

// The type, or nothing when the first bytes do not say it.
export function sniff(bytes) {
  const start = String.fromCharCode(...bytes.subarray(0, 16));
  for (const [type, [, ...marks]] of Object.entries(TYPES)) {
    if (
      marks.some(
        (mark) =>
          start.length >= mark.length &&
          [...mark].every((c, i) => c === start[i] || (c === "." && mark.includes("...."))),
      ) &&
      !(type === "image/bmp" && bytes.length < 26)
    ) {
      return type;
    }
  }
  const text = new TextDecoder().decode(bytes.subarray(0, 4096));
  return /^\uFEFF?(?:\s|<\?xml[^]*?\?>|<!--[^]*?-->|<!DOCTYPE svg[^>[]*>)*<svg[\s>]/i.test(text)
    ? "image/svg+xml"
    : undefined;
}

export const extension = (type) => TYPES[type.split(";")[0].trim().toLowerCase()]?.[0] || "bin";
