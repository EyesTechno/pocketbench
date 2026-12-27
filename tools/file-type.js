// What a file is, from its first bytes: the name and the type that the system gives can be wrong or missing.
// Where a mark is only letters, it has the next bytes too: a CSV can start with "BMI" and a text with "ID3".
const TYPES = {
  "image/png": ["png", "\x89PNG\r\n\x1a\n"],
  "image/jpeg": ["jpg", "\xff\xd8\xff"],
  "image/gif": ["gif", "GIF87a", "GIF89a"],
  "image/bmp": ["bmp", "BM....\0\0\0\0"],
  "image/x-icon": ["ico", "\0\0\x01\0"],
  "image/webp": ["webp", "RIFF....WEBP"],
  "image/avif": ["avif", "....ftypavif", "....ftypavis"],
  "image/heic": ["heic", "....ftyphei", "....ftyphevc"],
  "image/heif": ["heif", "....ftypmif1", "....ftypmsf1"],
  "image/tiff": ["tif", "II*\0", "MM\0*"],
  "image/svg+xml": ["svg"],
  "font/woff2": ["woff2", "wOF2\0\x01\0\0", "wOF2OTTO"],
  "font/woff": ["woff", "wOFF\0\x01\0\0", "wOFFOTTO"],
  "font/otf": ["otf", "OTTO\0"],
  "font/ttf": ["ttf", "\0\x01\0\0"],
  "application/pdf": ["pdf", "%PDF-"],
  "application/zip": ["zip", "PK\x03\x04"],
  "application/gzip": ["gz", "\x1f\x8b\x08"],
  "application/wasm": ["wasm", "\0asm"],
  "audio/mpeg": ["mp3", "ID3\x02", "ID3\x03", "ID3\x04"],
  "audio/ogg": ["ogg", "OggS\0"],
  "audio/wav": ["wav", "RIFF....WAVE"],
  "audio/mp4": ["m4a", "....ftypM4A"],
  "video/quicktime": ["mov", "....ftypqt"],
  "video/mp4": ["mp4", "....ftyp"],
  "video/webm": ["webm", "\x1aE\xdf\xa3"],
  "video/x-matroska": ["mkv"],
  "text/plain": ["txt"],
  "text/html": ["html"],
  "text/css": ["css"],
  "text/javascript": ["js"],
  "application/json": ["json"],
  "text/csv": ["csv"],
  "application/xml": ["xml"],
};

// Other right names for a type. A video and its sound share the format, and many documents are a ZIP inside.
const OTHER_NAMES = {
  "image/jpeg": /^image\/(?:jpg|pjpeg)$/,
  "image/bmp": /^image\/x-(?:ms-)?bmp$/,
  "image/x-icon": /^image\/(?:vnd\.microsoft\.icon|ico)$/,
  "image/heic": /^image\/hei[cf](?:-sequence)?$/,
  "image/heif": /^image\/(?:avif|hei[cf](?:-sequence)?)$/,
  "font/woff": /^application\/(?:x-)?font-woff$/,
  "font/woff2": /^application\/(?:x-)?font-woff2$/,
  "font/otf": /^(?:font\/(?:sfnt|opentype)|application\/(?:x-font-(?:otf|opentype)|vnd\.ms-opentype))$/,
  "font/ttf": /^(?:font\/(?:sfnt|truetype)|application\/x-font-(?:ttf|truetype))$/,
  "application/zip": /^application\/(?:[\w.-]+\+zip|vnd\..+|java-archive|x-zip-compressed)$/,
  "application/gzip": /^application\/x-gzip$/,
  "audio/mpeg": /^audio\/(?:mp3|x-mpeg|x-mp3)$/,
  "audio/ogg": /^(?:video|application)\/ogg$/,
  "audio/wav": /^audio\/(?:x-wav|wave|vnd\.wave)$/,
  "audio/mp4": /^(?:audio\/(?:x-m4a|m4a)|video\/mp4)$/,
  "video/mp4": /^(?:audio\/mp4|video\/(?:x-m4v|3gpp2?))$/,
  "video/webm": /^audio\/webm$/,
  "video/x-matroska": /^(?:audio|video)\/(?:x-)?matroska$/,
};

// Whether a type, such as "image/JPG; a=b", is a right name for the one that the first bytes say.
export function isSameType(said, found) {
  const name = said.split(";")[0].trim().toLowerCase();
  return name === found || !!OTHER_NAMES[found]?.test(name);
}

// WebM is a kind of Matroska, and its first bytes say in letters which one it is.
function describeWebm(bytes) {
  const start = String.fromCharCode(...bytes.subarray(0, 64));
  return start.includes("matroska") ? "video/x-matroska" : "video/webm";
}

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
      return type === "video/webm" ? describeWebm(bytes) : type;
    }
  }
  const text = new TextDecoder().decode(bytes.subarray(0, 4096));
  return /^\uFEFF?(?:\s|<\?xml[^]*?\?>|<!--[^]*?-->|<!DOCTYPE svg[^>[]*>)*<svg[\s>]/i.test(text)
    ? "image/svg+xml"
    : undefined;
}

export const extension = (type) => TYPES[type.split(";")[0].trim().toLowerCase()]?.[0] || "bin";
