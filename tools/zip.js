import { utf8 } from "./bytes.js";
import { crc32 } from "./rolling.js";

// Puts files in a ZIP without compressing them: images already are. `files` has { name, bytes }.
export function zip(files, now = new Date()) {
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const day = (Math.max(0, now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const used = new Set();
  const parts = [];
  const index = [];
  let at = 0;
  let listed = 0;
  for (const { name, bytes } of files) {
    // Two photos of different folders can have the same name, and some systems do not tell capitals apart.
    let own = name.replace(/[\\/:*?"<>|\0-\x1f]/g, "_");
    for (let n = 2; used.has(own.toLowerCase()); n++) {
      own = name.replace(/[\\/:*?"<>|\0-\x1f]/g, "_").replace(/(\.[^.]*)?$/, (end) => ` (${n})${end}`);
    }
    used.add(own.toLowerCase());
    const title = utf8(own);
    const crc = crc32();
    crc.add(bytes);
    // Version, names in UTF-8, no compression, time, day, CRC, both sizes, length of the name and nothing extra.
    const common = new Uint8Array(26);
    const view = new DataView(common.buffer);
    [20, 0x800, 0, time, day].forEach((n, i) => view.setUint16(i * 2, n, true));
    [parseInt(crc.end(), 16), bytes.length, bytes.length].forEach((n, i) => view.setUint32(10 + i * 4, n, true));
    view.setUint16(22, title.length, true);
    parts.push(Uint8Array.of(80, 75, 3, 4), common, title, bytes);
    const rest = new Uint8Array(14);
    new DataView(rest.buffer).setUint32(10, at, true);
    index.push(Uint8Array.of(80, 75, 1, 2, 20, 0), common, rest, title);
    at += 30 + title.length + bytes.length;
    listed += 46 + title.length;
  }
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  end.set([80, 75, 5, 6]);
  view.setUint16(8, files.length, true);
  view.setUint16(10, files.length, true);
  view.setUint32(12, listed, true);
  view.setUint32(16, at, true);
  return new Blob([...parts, ...index, end], { type: "application/zip" });
}
