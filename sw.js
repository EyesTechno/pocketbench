// Opens the page from a saved copy of all its files, so that it works without a connection and never mixes two
// versions. Each visit first looks for a new version. If the network does not answer in time, the last whole copy
// opens and the search goes on behind.
const START = new URL("./", self.location).href;
const ROOTS = ["./", "style.css", "app.js", "page/saved-theme.js", "manifest.webmanifest", "icon.svg"];
const PATIENCE = 3000; // Milliseconds to wait for a new version before opening the last one.
const LIMIT = 60000; // Milliseconds for the whole search.
const MOST_READINGS = 4; // To see that a new version is complete.

// Each version goes in a cache of its own, named with its date. `done` is the last thing written in it.
const PREFIX = "pocketbench-";
const IS_COPY = /^pocketbench-\d+$/;
const DONE = `${START}done`;
// Which copy each open page uses. It is written down because the browser can stop this worker at any time.
const CLIENTS = `${PREFIX}clients`;

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const withoutQuery = (url) => url.replace(/[?#].*/, "");

// import { a } from "./a.js"; or export const WORKER = "./worker.js"; or import("./a.js")
const IMPORT = /^(?:import|export)\b[^;"']*["'](\.[^"']+)["'];|\bimport\(["'](\.[^"']+)["']\)/gm;
// Any other address of a module, such as that of a worker.
const NAMED = /["'](\.{1,2}\/[\w./-]+\.js)["']/g;
const pathsIn = (text, pattern) => Array.from(text.matchAll(pattern), (match) => match[1] || match[2]);

// Downloads each file only once. A file that does not exist is null.
function createDownloads({ signal, priority }) {
  const downloads = new Map();
  async function download(url) {
    const response = await fetch(url, { cache: "no-cache", signal, priority });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    return { text: await response.text(), type: response.headers.get("content-type") };
  }
  return (url) => {
    if (!downloads.has(url)) downloads.set(url, download(url));
    return downloads.get(url);
  };
}

// Reads the page and every module it names, as a map from each address to { text, type }.
async function readPage(options, known) {
  const download = createDownloads(options);
  // Asking at once for the files of the last copy saves following the imports one step at a time.
  for (const url of known) download(url).catch(() => {});
  const found = new Map();
  async function follow(url, isNeeded) {
    if (found.has(url)) return;
    found.set(url, null); // So that nobody else follows it.
    const file = await download(url);
    if (!file) {
      found.delete(url);
      // Without a file that another one imports, the version is not whole.
      if (isNeeded) throw new Error(`404 ${url}`);
      return;
    }
    found.set(url, file);
    if (!url.endsWith(".js")) return;
    const imported = new Set(pathsIn(file.text, IMPORT));
    const paths = new Set([...imported, ...pathsIn(file.text, NAMED)]);
    await Promise.all(Array.from(paths, (path) => follow(new URL(path, url).href, imported.has(path))));
  }
  await Promise.all(ROOTS.map((path) => follow(new URL(path, START).href, true)));
  return found;
}

const areEqual = (a, b) => a.size === b.size && [...a].every(([url, { text }]) => b.get(url)?.text === text);

const dateOf = (name) => Number(name.slice(PREFIX.length));

// The name of the newest whole copy.
async function newest() {
  const copies = (await caches.keys()).filter((name) => IS_COPY.test(name));
  copies.sort((a, b) => dateOf(b) - dateOf(a));
  for (const name of copies) {
    const cache = await caches.open(name);
    if (await cache.match(DONE)) return name;
  }
}

async function readCopy(name) {
  const files = new Map();
  if (!name) return files;
  const cache = await caches.open(name);
  const urls = (await cache.keys()).map(({ url }) => url).filter((url) => url !== DONE);
  const read = async (url) => files.set(url, { text: await (await cache.match(url)).text() });
  await Promise.all(urls.map(read));
  return files;
}

async function saveCopy(name, files) {
  const cache = await caches.open(name);
  const save = ([url, { text, type }]) => {
    // The browser must not keep files on its own, or it would reuse them in the next version without asking here.
    const headers = { "content-type": type, "cache-control": "no-store" };
    return cache.put(url, new Response(text, { headers }));
  };
  await Promise.all([...files].map(save));
  await cache.put(DONE, new Response());
}

// Saves the version that is online, if it is another one. Returns the name of its copy.
async function refresh(options) {
  const last = await newest();
  const old = await readCopy(last);
  let files = await readPage(options, old.keys());
  if (areEqual(files, old)) return last;
  // A version can go live halfway through: it counts once two readings in a row are the same.
  for (let reading = 1; ; reading++) {
    const again = await readPage(options, files.keys());
    if (areEqual(files, again)) break;
    if (reading === MOST_READINGS) throw new Error("The page keeps changing");
    files = again;
  }
  const name = PREFIX + Math.max(Date.now(), last ? dateOf(last) + 1 : 0);
  await saveCopy(name, files);
  return name;
}

let search = null;
function lookForNew(priority) {
  // Pages that open together share a search, but a stuck one does not hold back the next visit.
  if (search && Date.now() - search.start < PATIENCE) return search.result;
  search?.stop.abort();
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), LIMIT);
  const mine = { start: Date.now(), stop };
  mine.result = refresh({ signal: stop.signal, priority }).finally(() => {
    clearTimeout(timer);
    if (search === mine) search = null;
  });
  search = mine;
  return mine.result;
}

const addressOf = (clientId) => `${START}client/${clientId}`;
const arriving = new Set(); // Pages that are not on the list of open ones yet.

async function rememberCopy(clientId, name) {
  if (!clientId) return;
  arriving.add(addressOf(clientId));
  const cache = await caches.open(CLIENTS);
  await cache.put(addressOf(clientId), new Response(name));
}

async function copyOf(clientId) {
  const cache = await caches.open(CLIENTS);
  const written = await cache.match(addressOf(clientId));
  return written ? written.text() : newest();
}

// A page that opened before there was a copy has loaded only some of its files. The rest have to come from the same copy
// for as long as it is open.
async function tieOpenPages() {
  const name = await newest();
  const cache = await caches.open(CLIENTS);
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  for (const { id } of clients) {
    if (name && !(await cache.match(addressOf(id)))) await rememberCopy(id, name);
  }
}

// Deletes the copies that no page uses.
async function tidy() {
  const clients = await self.clients.matchAll({ includeUncontrolled: true, type: "all" });
  const open = new Set(clients.map(({ id }) => addressOf(id)));
  for (const address of arriving) {
    if (open.has(address)) arriving.delete(address);
    else open.add(address);
  }
  const cache = await caches.open(CLIENTS);
  const used = new Set([await newest(), CLIENTS]);
  for (const { url } of await cache.keys()) {
    if (open.has(url)) used.add(await (await cache.match(url)).text());
    else await cache.delete(url);
  }
  const isOurs = (name) => name === "pocketbench" || name.startsWith(PREFIX);
  for (const name of await caches.keys()) if (isOurs(name) && !used.has(name)) await caches.delete(name);
}

async function openPage(event) {
  const looking = lookForNew().catch(() => null);
  event.waitUntil(looking); // It goes on after the page opens.
  const name = (await Promise.race([looking, wait(PATIENCE)])) || (await newest());
  if (!name) return fetch(event.request);
  await rememberCopy(event.resultingClientId, name);
  event.waitUntil(looking.then(tidy));
  return (await caches.open(name)).match(START);
}

async function openFile({ request, clientId, resultingClientId }) {
  const name = await copyOf(clientId);
  if (!name) return fetch(request);
  // A worker is a client too, and has to import from the same copy as the page that started it.
  if (request.destination === "worker") await rememberCopy(resultingClientId, name);
  const cache = await caches.open(name);
  return (await cache.match(withoutQuery(request.url))) || fetch(request);
}

async function takeOver() {
  await tieOpenPages();
  await tidy();
  await self.clients.claim();
}

// The first visit has the page on screen already, and this must not slow it down.
addEventListener("install", (event) => event.waitUntil(lookForNew("low").then(() => self.skipWaiting())));
addEventListener("activate", (event) => event.waitUntil(takeOver()));
addEventListener("fetch", (event) => {
  const { method, mode, url } = event.request;
  const file = withoutQuery(url);
  if (method !== "GET" || !file.startsWith(START)) return;
  if (mode !== "navigate") event.respondWith(openFile(event));
  else if (file === START || file === `${START}index.html`) event.respondWith(openPage(event));
});
