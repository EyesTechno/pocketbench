import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { test, expect } from "@playwright/test";

test.use({ serviceWorkers: "allow" });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };

test("can be installed", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  const client = await page.context().newCDPSession(page);
  const { errors, data } = await client.send("Page.getAppManifest");
  expect(errors).toEqual([]);
  expect(JSON.parse(data).name).toBe("Pocketbench");
  const { installabilityErrors } = await client.send("Page.getInstallabilityErrors");
  // Test browsers run in private mode, which never offers to install.
  expect(installabilityErrors.filter((e) => e.errorId !== "in-incognito")).toEqual([]);
});

test("opens without a connection and picks up a new version", async ({ page }) => {
  let name = "Pocketbench", up = true;
  const server = createServer(async (req, res) => {
    if (!up) return req.socket.destroy();
    const path = new URL(req.url, "http://x").pathname.slice(1) || "index.html";
    try {
      const text = await readFile(new URL(`../${path}`, import.meta.url), "utf8");
      res.writeHead(200, { "content-type": TYPES[extname(path)], "cache-control": "max-age=600" }).end(path === "app.js" ? text.replace('el("h1", { textContent: "Pocketbench" })', `el("h1", { textContent: "${name}" })`) : text);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((done) => server.listen(0, "localhost", done));
  const url = `http://localhost:${server.address().port}/`, title = page.getByRole("heading", { level: 1 });
  try {
    await page.goto(url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    up = false;
    await page.goto(`${url}?from=link#json`);
    await page.reload();
    await page.getByRole("button", { name: "Use an example" }).click();
    await expect(page.locator("pre")).toContainText("Ada");
    // This one runs in a worker, which nothing imports.
    await page.goto(`${url}#regex`);
    await page.getByRole("button", { name: "Use an example" }).click();
    await expect(page.locator("pre").first()).not.toBeEmpty();
    up = true; name = "New version";
    await page.goto(url);
    await expect(title).toHaveText("New version");
    up = false;
    await page.reload();
    await expect(title).toHaveText("New version");
  } finally { server.closeAllConnections(); server.close(); }
});
