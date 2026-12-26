// Serves the page to the browser tests. python3 -m http.server resets connections when several pages load every tool at
// once.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
};
const root = new URL("../", import.meta.url);

createServer(async (request, response) => {
  // The URL parser removes any "..", so the path cannot leave the project.
  const { pathname } = new URL(request.url, "http://localhost");
  try {
    const body = await readFile(new URL(`.${pathname.endsWith("/") ? `${pathname}index.html` : pathname}`, root));
    response
      .writeHead(200, { "content-type": TYPES[extname(pathname) || ".html"] || "application/octet-stream" })
      .end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(process.argv[2], "localhost");
