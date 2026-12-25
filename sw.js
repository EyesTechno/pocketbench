// Keeps a copy of the page so that it opens without a connection.
// The network always goes first: a new version shows up on the next load, with nothing to bump here.
const NAME = "pocketbench", START = new URL("./", self.location).href;

// The host lets the browser reuse files for some minutes without asking, which would skip this worker and mix versions.
const fresh = (response) => {
  const headers = new Headers(response.headers);
  headers.set("cache-control", "no-cache");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
};

// Saves the page and every module it imports, however many tools there are.
async function save() {
  const cache = await caches.open(NAME), seen = new Set();
  const add = async (url) => {
    if (seen.has(url)) return;
    seen.add(url);
    const response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) return;
    const code = url.endsWith(".js") ? await response.clone().text() : "";
    await cache.put(url, response);
    await Promise.all(Array.from(code.matchAll(/^(?:import|export)\b[^;]*?["'](\.{1,2}\/[^"']+)["'];/gm), ([, path]) => add(new URL(path, url).href)));
  };
  await Promise.all(["./", "style.css", "app.js"].map((path) => add(new URL(path, START).href)));
}

async function answer(event) {
  const { request } = event, file = request.url.replace(/[?#].*/, "");
  let response;
  try { response = await fetch(request, { cache: "no-cache" }); } catch { /* no connection */ }
  if (response?.ok) { const copy = response.clone(); event.waitUntil(caches.open(NAME).then((cache) => cache.put(file, copy))); return fresh(response); }
  if (response && response.status < 500) return response;
  const saved = await (await caches.open(NAME)).match(request.mode === "navigate" ? START : file);
  return (saved && fresh(saved)) || response || Response.error();
}

addEventListener("install", (event) => event.waitUntil(save().then(() => self.skipWaiting())));
addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
addEventListener("fetch", (event) => {
  if (event.request.method === "GET" && event.request.url.startsWith(START)) event.respondWith(answer(event));
});
