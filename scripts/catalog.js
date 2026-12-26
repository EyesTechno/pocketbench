// Writes page/catalog.js: `npm run catalog`.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as tools from "../tools/index.js";

// export { default as base64 } from "./base64.js";
const LINE = /^export \{ default as (\w+) \} from "\.\/([\w-]+\.js)";$/gm;

const HEADER = `// What the page knows about each tool before it loads: its texts, the fields that take a text or a file, and where its
// code is. Written by \`npm run catalog\` from the files in tools/. Do not edit it.
export default {`;

// The fields that a tool works on. The others only change how it works.
const isMain = (field) => field.type === "file" || "example" in field;

const summaryOfField = ({ id, type, accept, multiple }) => ({ id, type, accept, multiple });

// What the page has to know about a tool to list it, find it and send things to it.
export const summary = ({ name, about, category, again, fields }) => ({
  name,
  about,
  category,
  again,
  takes: fields.filter(isMain).map(summaryOfField),
});

function write() {
  const list = readFileSync(new URL("../tools/index.js", import.meta.url), "utf8");
  const files = Object.fromEntries(Array.from(list.matchAll(LINE), ([, id, file]) => [id, file]));
  const entries = Object.entries(tools).map(([id, tool]) => {
    const known = JSON.stringify(summary(tool)).slice(1, -1);
    // The address is written in full, so that sw.js finds the file.
    return `${id}: { ${known}, load: () => import("../tools/${files[id]}") },`;
  });
  return [HEADER, ...entries, "};\n"].join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(write());
