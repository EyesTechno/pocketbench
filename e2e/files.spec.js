import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
// What the browser gives when someone drops or pastes a file.
const files = (page, name) => page.evaluateHandle(([data, name]) => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name, { type: "image/png" })); return d; }, [PNG, name]);

test("takes a file dropped or pasted anywhere on the page", async ({ page }) => {
  await page.goto("/#imageBase64");
  await page.locator("h1").dispatchEvent("drop", { dataTransfer: await files(page, "dropped.png") });
  await expect(page.locator("pre").first()).toHaveText(`data:image/png;base64,${PNG}`);
  await expect(page.getByRole("img", { name: "dropped.png" })).toBeVisible();
  await expect(page.locator("pre").nth(2)).toHaveText(`<img src="data:image/png;base64,${PNG}" width="1" height="1" alt="">`);
  await page.evaluate((clipboardData) => document.body.dispatchEvent(Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData })), await files(page, "pasted.png"));
  await expect(page.getByRole("img", { name: "pasted.png" })).toBeVisible();
  // A tool without a file field ignores it.
  await page.goto("/#dataUrl");
  await page.locator("h1").dispatchEvent("drop", { dataTransfer: await files(page, "a.png") });
  await expect(page.locator("pre")).toHaveCount(0);
});

test("turns Base64 back into the same file", async ({ page }) => {
  await page.goto("/#dataUrl");
  await page.locator("#field-text").fill(PNG);
  await expect(page.getByRole("img", { name: "The image" })).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download: Image" }).click()]);
  expect(file.suggestedFilename()).toBe("file.png");
  expect((await readFile(await file.path())).toString("base64")).toBe(PNG);
});

test("copies an image as an image", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test read the clipboard");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/#dataUrl");
  await page.locator("#field-text").fill(PNG);
  await page.getByRole("button", { name: "Copy: Image" }).click();
  await expect(page.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(async () => (await navigator.clipboard.read())[0].types)).toEqual(["image/png"]);
});

test("nothing inside an SVG runs", async ({ page }) => {
  const asked = [];
  page.on("request", (r) => r.url().includes("evil") && asked.push(r.url()));
  await page.goto("/#dataUrl");
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9" onload="document.title=1"><script>parent.document.title="evil"</script><image href="http://localhost/evil.png" width="9" height="9"/><rect width="9" height="9"/></svg>';
  await page.locator("#field-text").fill(`data:image/svg+xml;base64,${btoa(svg)}`);
  await expect(page.getByRole("img", { name: "The image" })).toBeVisible();
  await expect.poll(() => page.getByRole("img").evaluate((i) => i.complete && i.naturalWidth)).toBe(9);
  await expect(page).toHaveTitle("Base64 to image or file | Pocketbench");
  expect(asked).toEqual([]);
});
