// The page opens with the code of the tool on screen and no other.
import { expect, test } from "@playwright/test";
import catalog from "../page/catalog.js";
import { finder } from "./helpers.js";

const fileOf = (id) => String(catalog[id].load).match(/tools\/[\w-]+\.js/)[0];
const isTool = (path) => Object.keys(catalog).some((id) => fileOf(id) === path);

// Keeps the path of every file that the page asks for.
function record(page) {
  const paths = [];
  page.on("request", (request) => paths.push(new URL(request.url()).pathname.slice(1)));
  return { tools: () => paths.filter(isTool) };
}

// Leaves the code of a tool without an answer until someone calls what this returns.
async function hold(page, id) {
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(`**/${fileOf(id)}`, async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

const heading = (page) => page.getByRole("heading", { level: 1 });
const jsonCard = (page) => page.getByRole("main").getByRole("link", { name: /^JSON formatter/ });

test("loads only the tool on screen", async ({ page }) => {
  const asked = record(page);
  await page.goto("/");
  await expect(jsonCard(page)).toBeVisible();
  await page.locator("#anything").fill("[1]");
  expect(asked.tools()).toEqual([]);
  await page.goto("/#base64");
  await expect(page.locator("#field-text")).toBeVisible();
  expect(asked.tools()).toEqual([fileOf("base64")]);
});

test("loads a tool when someone points at it or reaches it with the keyboard", async ({ page }) => {
  const asked = record(page);
  await page.goto("/");
  await jsonCard(page).hover();
  await expect.poll(asked.tools).toEqual([fileOf("json")]);
  await page.getByRole("main").getByRole("link", { name: /^UUID/ }).focus();
  await expect.poll(asked.tools).toContain(fileOf("uuid"));
  await page.keyboard.press("/");
  await finder(page).fill("crontab");
  await expect.poll(asked.tools).toContain(fileOf("cron"));
});

test("nothing moves and nothing is lost while a tool loads", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto("/#base64");
  await page.locator("#field-text").fill("mine");
  const release = await hold(page, "json");
  await page.goto("/#json");
  await expect(heading(page)).toHaveText("JSON formatter");
  await expect(heading(page)).toBeFocused();
  await expect(page.getByRole("status")).toHaveText("Opening…");
  const places = () =>
    page.evaluate(() => {
      const parts = ["h1", "main > header", "main", "#aside", "#side", "footer"];
      return parts.map((part) => JSON.stringify(document.querySelector(part).getBoundingClientRect()));
    });
  const before = await places();
  release();
  await expect(page.locator("#field-text")).toBeVisible();
  expect(await places()).toEqual(before);
  await expect(heading(page)).toBeFocused();
  await page.goto("/#base64");
  await expect(page.locator("#field-text")).toHaveValue("mine");
});

test("a tool that arrives late does not take the place of another one", async ({ page }) => {
  await page.goto("/");
  const release = await hold(page, "json");
  await page.goto("/#json");
  await expect(heading(page)).toHaveText("JSON formatter");
  await page.goto("/#uuid");
  await expect(page.locator("pre")).not.toBeEmpty();
  const arrived = page.waitForResponse(`**/${fileOf("json")}`);
  release();
  await arrived;
  await expect(heading(page)).toHaveText("UUID generator");
  await expect(page.locator("#field-indent")).toHaveCount(0);
});

test("is ready to write in a tool that took a moment to load", async ({ page }) => {
  await page.goto("/");
  const release = await hold(page, "json");
  await page.keyboard.press("/");
  await finder(page).fill("json formatter");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Opening…");
  release();
  await expect(page.locator("#field-text")).toBeFocused();
});

test("says that a tool did not load, and tries again", async ({ page }) => {
  await page.goto("/#base64");
  await page.locator("#field-text").fill("mine");
  const address = `**/${fileOf("json")}`;
  await page.route(address, (route) => route.abort());
  await page.goto("/#json");
  await expect(page.getByRole("status")).toContainText("This tool did not load.");
  await page.unroute(address);
  await page.getByRole("button", { name: "Try again" }).click();
  await page.locator("#field-text").fill("[1]");
  await expect(page.locator("pre")).toHaveText("[\n  1\n]");
  await page.goto("/#base64");
  await expect(page.locator("#field-text")).toHaveValue("mine");
});

test("offers to try again when a tool does not answer", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  const release = await hold(page, "json");
  await page.goto("/#json");
  await expect(heading(page)).toHaveText("JSON formatter");
  await page.clock.runFor(16_000);
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  release();
  await expect(page.locator("#field-text")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
});

test("a favourite generator that did not load says so", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("pocketbench-favourites", '["uuid"]'));
  await page.route(`**/${fileOf("uuid")}`, (route) => route.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Generate and copy: UUID generator" }).click();
  await expect(page.getByRole("main").getByRole("status").last()).toContainText("This tool did not load.");
});

test("connects only to its own files, whatever is opened", async ({ page, baseURL }) => {
  const outside = [];
  page.on("request", (request) => {
    const { protocol, origin } = new URL(request.url());
    if (!["data:", "blob:"].includes(protocol) && origin !== baseURL) outside.push(request.url());
  });
  // This one is a page of its own on the same site.
  await page.route("**/unbinary/**", (route) => route.fulfill({ contentType: "text/html", body: "" }));
  await page.goto("/");
  for (const [id, { name }] of Object.entries(catalog)) {
    await page.goto(`/#${id}`);
    await expect(page).toHaveTitle(`${name.en} | Pocketbench`);
    await expect(page.locator("main.opening")).toHaveCount(0);
  }
  expect(outside).toEqual([]);
  const policy = await page.locator("meta[http-equiv=Content-Security-Policy]").getAttribute("content");
  expect(policy).toContain("default-src 'none'; script-src 'self';");
  expect(policy).toContain("connect-src 'none';");
});
