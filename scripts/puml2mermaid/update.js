// Copies the converter of https://github.com/EyesTechno/puml2mermaid, without its command, and writes down which commit
// it is. Without a commit it takes the last one:
//   npm run puml2mermaid
//   npm run puml2mermaid -- 2314dfc78bd29d1ae63bda1ebf34dbaf7b40fdf5
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

const REPOSITORY = "EyesTechno/puml2mermaid";
const START = "convert.js";
const COPY = new URL("../../tools/vendor/puml2mermaid/", import.meta.url);
const SOURCE = new URL("source.json", import.meta.url);

// import { convert } from './convert.js';
const IMPORT = /^import\b[^;]*?from '([^']+)';/gm;
const SAME_FOLDER = /^\.\/([\w-]+\.js)$/;

async function download(address, headers) {
  const response = await fetch(address, { headers });
  if (!response.ok) throw new Error(`${response.status} ${address}`);
  return response.text();
}

const lastCommit = () =>
  download(`https://api.github.com/repos/${REPOSITORY}/commits/main`, { accept: "application/vnd.github.sha" });

function importsOf(name, text) {
  return Array.from(text.matchAll(IMPORT), ([, path]) => {
    const [, file] = SAME_FOLDER.exec(path) ?? [];
    if (!file) throw new Error(`${name} needs ${path}, which a browser does not have`);
    return file;
  });
}

// The first file and all those that it needs.
async function downloadConverter(folder) {
  const files = new Map();
  const waiting = [START];
  for (const name of waiting) {
    if (files.has(name)) continue;
    const text = await download(`${folder}/src/${name}`);
    files.set(name, text);
    waiting.push(...importsOf(name, text));
  }
  return files;
}

const sumOf = (text) => createHash("sha256").update(text).digest("hex");

const [commit = await lastCommit()] = process.argv.slice(2);
if (!/^[\da-f]{40}$/.test(commit)) throw new Error("Give the 40 characters of the commit");

const folder = `https://raw.githubusercontent.com/${REPOSITORY}/${commit}`;
const files = await downloadConverter(folder);
files.set("LICENSE", await download(`${folder}/LICENSE`));

rmSync(COPY, { recursive: true, force: true });
mkdirSync(COPY);
const names = [...files.keys()].sort();
for (const name of names) writeFileSync(new URL(name, COPY), files.get(name));
const sums = Object.fromEntries(names.map((name) => [name, sumOf(files.get(name))]));
writeFileSync(SOURCE, `${JSON.stringify({ repository: REPOSITORY, commit, files: sums }, null, 2)}\n`);
