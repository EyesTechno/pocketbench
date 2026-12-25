// Opens the page from a saved copy of all its files, so that it works without a connection and never mixes two versions.
// Each visit first looks for a new version. If the network does not answer in time, the last whole copy opens and the search goes on behind.
const PREFIX = "pocketbench-", START = new URL("./", self.location).href, CLIENTS = `${PREFIX}clients`;
const PATIENCE = 3000, LIMIT = 60000;
const ROOTS = ["./", "style.css", "app.js", "manifest.webmanifest", "icon.svg"];

// Reads the page and every module it names. An imported one that is missing means that the version is not whole.
async function read(signal, known) {
  const files = new Map();
  const get = (url) => {
    if (!files.has(url)) files.set(url, (async () => {
      const response = await fetch(url, { cache: "no-cache", signal });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      return { text: await response.text(), type: response.headers.get("content-type") };
    })());
    return files.get(url);
  };
  // Asking at once for the files of the last copy saves following the imports one step at a time.
  for (const url of known) get(url).catch(() => {});
  const found = new Map();
  const follow = async (url, needed) => {
    if (found.has(url)) return;
    found.set(url, null);
    const file = await get(url);
    if (!file) { found.delete(url); if (needed) throw new Error(`404 ${url}`); return; }
    found.set(url, file);
    if (!url.endsWith(".js")) return;
    const imports = new Set(Array.from(file.text.matchAll(/^(?:import|export)\b[^;"']*["'](\.[^"']+)["'];/gm), (m) => m[1]));
    // Workers are named in the code, not imported.
    const named = Array.from(file.text.matchAll(/["'](\.{1,2}\/[\w./-]+\.js)["']/g), (m) => m[1]);
    await Promise.all([...new Set([...imports, ...named])].map((path) => follow(new URL(path, url).href, imports.has(path))));
  };
  await Promise.all(ROOTS.map((path) => follow(new URL(path, START).href, true)));
  return found;
}

const equal = (a, b) => a.size === b.size && [...a].every(([url, { text }]) => b.get(url)?.text === text);

// The name of the newest whole copy.
async function newest() {
  const names = (await caches.keys()).filter((name) => /^pocketbench-\d+$/.test(name)).sort((a, b) => b.slice(PREFIX.length) - a.slice(PREFIX.length));
  for (const name of names) if (await (await caches.open(name)).match(`${START}done`)) return name;
}

async function refresh(signal) {
  const last = await newest(), old = new Map();
  if (last) {
    const cache = await caches.open(last);
    await Promise.all((await cache.keys()).map(async ({ url }) => { if (url !== `${START}done`) old.set(url, { text: await (await cache.match(url)).text() }); }));
  }
  let files = await read(signal, old.keys());
  if (equal(files, old)) return last;
  // A version can go live halfway through: it counts once two readings in a row are the same.
  for (let i = 0; ; i++) {
    const again = await read(signal, files.keys());
    if (equal(files, again)) break;
    if (i === 3) throw new Error("The page keeps changing");
    files = again;
  }
  const name = PREFIX + Math.max(Date.now(), last ? Number(last.slice(PREFIX.length)) + 1 : 0), cache = await caches.open(name);
  // The browser must not keep files on its own, or it would reuse them in the next version without asking here.
  await Promise.all([...files].map(([url, { text, type }]) => cache.put(url, new Response(text, { headers: { "content-type": type, "cache-control": "no-store" } }))));
  await cache.put(`${START}done`, new Response());
  return name;
}

let search = null;
function lookForNew() {
  // Pages that open together share a search, but a stuck one does not hold back the next visit.
  if (search && Date.now() - search.start < PATIENCE) return search.result;
  search?.stop.abort();
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), LIMIT), mine = { start: Date.now(), stop };
  mine.result = refresh(stop.signal).finally(() => { clearTimeout(timer); if (search === mine) search = null; });
  search = mine;
  return mine.result;
}

// Which copy each open page uses. It is written down because the browser can stop this worker at any time.
const arriving = new Set();
const page = (id) => `${START}client/${id}`;
async function remember(id, name) {
  if (!id) return;
  arriving.add(page(id)); // It is not on the list of open pages yet.
  await (await caches.open(CLIENTS)).put(page(id), new Response(name));
}
async function tidy() {
  const open = new Set((await self.clients.matchAll({ includeUncontrolled: true, type: "all" })).map(({ id }) => page(id)));
  for (const id of arriving) if (open.has(id)) arriving.delete(id); else open.add(id);
  const cache = await caches.open(CLIENTS), used = new Set([await newest(), CLIENTS]);
  for (const { url } of await cache.keys()) if (open.has(url)) used.add(await (await cache.match(url)).text()); else await cache.delete(url);
  for (const name of await caches.keys()) if ((name === "pocketbench" || name.startsWith(PREFIX)) && !used.has(name)) await caches.delete(name);
}

async function openPage(event) {
  const looking = lookForNew().catch(() => null);
  event.waitUntil(looking); // It goes on after the page opens.
  const name = await Promise.race([looking, new Promise((done) => setTimeout(done, PATIENCE))]) || await newest();
  if (!name) return fetch(event.request);
  await remember(event.resultingClientId, name);
  event.waitUntil(looking.then(tidy));
  return (await caches.open(name)).match(START);
}

async function openFile({ request, clientId, resultingClientId }) {
  const written = await (await caches.open(CLIENTS)).match(page(clientId)), name = written ? await written.text() : await newest();
  // A worker is a client too, and has to import from the same copy as the page that started it.
  if (name && request.destination === "worker") await remember(resultingClientId, name);
  return (name && await (await caches.open(name)).match(request.url.replace(/[?#].*/, ""))) || fetch(request);
}

addEventListener("install", (event) => event.waitUntil(lookForNew().then(() => self.skipWaiting())));
addEventListener("activate", (event) => event.waitUntil(tidy().then(() => self.clients.claim())));
addEventListener("fetch", (event) => {
  const { method, mode, url } = event.request, file = url.replace(/[?#].*/, "");
  if (method !== "GET" || !file.startsWith(START)) return;
  if (mode !== "navigate") event.respondWith(openFile(event));
  else if (file === START || file === `${START}index.html`) event.respondWith(openPage(event));
});
