import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { expect, test as base } from "@playwright/test";
import catalog from "../page/catalog.js";
import { example } from "./helpers.js";

base.use({ serviceWorkers: "allow" });

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
};
// Files that say which version they come from.
const MARKS = {
  "page/home.js": [
    'el("h1", { textContent: "Pocketbench" })',
    (version) => `el("h1", { textContent: "Pocketbench ${version}" })`,
  ],
  "page/catalog.js": ["JSON formatter", (version) => `JSON formatter ${version}`],
  "tools/json.js": ['en: "Style"', (version) => `en: "Style ${version}"`],
  "tools/regex-match.js": ["`${match.index}-", (version) => `\`${version}: \${match.index}-`],
};

// A site that can publish a version, go down or leave requests without an answer.
const test = base.extend({
  site: async ({}, use) => {
    const site = { version: "v1", up: true, hangs: () => false, isMissing: () => false, asked: () => {} };
    const server = createServer(async (req, res) => {
      const path = new URL(req.url, "http://x").pathname.slice(1) || "index.html";
      site.asked(path);
      if (!site.up) return req.socket.destroy();
      if (site.hangs(path)) return;
      if (site.isMissing(path)) return res.writeHead(404).end();
      const { version } = site;
      try {
        let text = await readFile(new URL(`../${path}`, import.meta.url), "utf8");
        if (MARKS[path]) {
          const [from, to] = MARKS[path];
          expect(text).toContain(from);
          text = text.replace(from, () => to(version));
        }
        res.writeHead(200, { "content-type": TYPES[extname(path)], "cache-control": "max-age=600" }).end(text);
      } catch {
        res.writeHead(404).end();
      }
    });
    await new Promise((done) => server.listen(0, "localhost", done));
    site.url = `http://localhost:${server.address().port}/`;
    await use(site);
    server.closeAllConnections();
    server.close();
  },
});

// Opens the site and then a tool, and returns the versions of the page, of the list and of the tool.
async function visit(page, { url }) {
  // From one tool to the start page nothing would load.
  await page.goto("about:blank");
  await page.goto(url);
  const title = await page.getByRole("heading", { level: 1 }).textContent();
  const name = await page.locator('main a[href="#json"] strong').first().textContent();
  await page.goto(`${url}#json`);
  const label = await page.locator("label[for=field-indent]").textContent();
  return [title.replace("Pocketbench ", ""), name.replace("JSON formatter ", ""), label.replace("Style ", "")];
}
const all = (version) => [version, version, version];
// Visits the page until it has that version. On a busy computer the last copy can open once more before, but never a mix.
async function reach(page, site, version) {
  let seen;
  do {
    seen = await visit(page, site);
    expect(seen).toEqual(all(seen[0]));
  } while (seen[0] !== version);
}
// Waits until the files come from the saved copy.
const ready = (page) => page.waitForFunction(() => navigator.serviceWorker.controller);

test("can be installed", async ({ page, browserName }) => {
  await page.goto("/");
  const address = await page.locator("link[rel=manifest]").evaluate((link) => link.href);
  const manifest = await (await page.request.get(address)).json();
  expect(manifest).toMatchObject({ name: "Pocketbench", display: "standalone", start_url: "./" });
  const iconWidth = await page.evaluate(async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image.naturalWidth;
  }, manifest.icons[0].src);
  expect(iconWidth).toBeGreaterThan(0);
  await ready(page);
  if (browserName !== "chromium") return;
  // Only Chromium can say what it thinks of it.
  const client = await page.context().newCDPSession(page);
  expect((await client.send("Page.getAppManifest")).errors).toEqual([]);
  const { installabilityErrors } = await client.send("Page.getInstallabilityErrors");
  // Test browsers run in private mode, which never offers to install.
  expect(installabilityErrors.filter(({ errorId }) => errorId !== "in-incognito")).toEqual([]);
});

test("opens without a connection and picks up a new version", async ({ page, site }) => {
  expect(await visit(page, site)).toEqual(all("v1"));
  await ready(page);
  site.up = false;
  await page.goto(`${site.url}?from=link#json`);
  await page.reload();
  await example(page).click();
  await expect(page.locator("pre")).toContainText("Ada");
  // This one runs in a worker, which nothing imports.
  await page.goto(`${site.url}#regex`);
  await example(page).click();
  await expect(page.locator("pre").first()).toContainText("v1: 0-15");
  site.up = true;
  site.version = "v2";
  await reach(page, site, "v2");
  site.up = false;
  expect(await visit(page, site)).toEqual(all("v2"));
});

test("opens the last whole copy when the network does not answer", async ({ page, site }) => {
  await visit(page, site);
  await ready(page);
  site.version = "v2";
  site.hangs = () => true;
  expect(await visit(page, site)).toEqual(all("v1"));
  // Most of the new version arrives, but not all.
  site.hangs = (path) => path === "tools/json.js";
  expect(await visit(page, site)).toEqual(all("v1"));
  site.hangs = () => false;
  await reach(page, site, "v2");
});

test("does not mix files when a version goes live halfway through", async ({ page, site }) => {
  await visit(page, site);
  await ready(page);
  let left = 40;
  site.asked = () => {
    if (--left === 0) site.version = "v2";
  };
  const versions = await visit(page, site);
  expect(versions).toEqual(all(versions[0]));
  expect(left).toBeLessThan(0);
  await reach(page, site, "v2");
});

test("an open page keeps its version when another one gets a newer one", async ({ page, context, site }) => {
  await visit(page, site);
  await ready(page);
  await page.goto(`${site.url}?again#regex`);
  site.version = "v2";
  const other = await context.newPage();
  await reach(other, site, "v2");
  // Its worker had not loaded yet.
  await example(page).click();
  await expect(page.locator("pre").first()).toContainText("v1: 0-15");
  await other.goto(`${site.url}#regex`);
  await example(other).click();
  await expect(other.locator("pre").first()).toContainText("v2: 0-15");
});

test("the first visit saves every tool", async ({ page, site }) => {
  await page.goto(`${site.url}#json`);
  await ready(page);
  site.up = false;
  for (const [id, { name }] of Object.entries(catalog)) {
    if (id === "documents") continue; // A page of its own, which needs a connection.
    await page.goto(`${site.url}#${id}`);
    await expect(page.locator("h1")).toContainText(name.en);
    await expect(page.locator("main form")).toBeVisible();
  }
});

test("a page keeps its version from the first visit, although it has not loaded every tool", async ({
  page,
  context,
  site,
}) => {
  await page.goto(site.url);
  await ready(page);
  site.version = "v2";
  const other = await context.newPage();
  await reach(other, site, "v2");
  await page.locator('main a[href="#json"]').first().click();
  await expect(page.locator("label[for=field-indent]")).toHaveText("Style v1");
});

test("a version without one of its tools does not replace the last whole copy", async ({ page, site }) => {
  await visit(page, site);
  await ready(page);
  site.version = "v2";
  site.isMissing = (path) => path === "tools/uuid.js";
  expect(await visit(page, site)).toEqual(all("v1"));
  site.isMissing = () => false;
  await reach(page, site, "v2");
});
