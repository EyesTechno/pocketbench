import { expect, test } from "@playwright/test";
import { expectAccessible } from "./helpers.js";

const background = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const LIGHT = "rgb(240, 240, 242)";
const DARK = "rgb(28, 28, 31)";

test("changes between light and dark, and remembers it", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/#uuid");
  const result = await page.locator("pre").first().textContent();

  await page.getByRole("button", { name: "Dark mode" }).click();

  expect(await background(page)).toBe(DARK);
  // The tool stays as it was.
  await expect(page.locator("pre").first()).toHaveText(result);
  await expectAccessible(page);
  await page.reload();
  expect(await background(page)).toBe(DARK);
  await page.getByRole("button", { name: "Light mode" }).click();
  expect(await background(page)).toBe(LIGHT);
});

test("follows the system until someone chooses, and again after going back", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  expect(await background(page)).toBe(DARK);
  await page.getByRole("button", { name: "Light mode" }).click();
  expect(await background(page)).toBe(LIGHT);
  await page.getByRole("button", { name: "Dark mode" }).click();

  await page.emulateMedia({ colorScheme: "light" });

  expect(await background(page)).toBe(LIGHT);
  await expect(page.getByRole("button", { name: "Dark mode" })).toBeVisible();
});

test("has the saved colors before the page draws anything", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(() => localStorage.setItem("pocketbench-theme", "dark"));
  await page.route("**/app.js", (route) => route.abort());
  await page.goto("/");
  expect(await background(page)).toBe(DARK);
});

test("changes the colors from the search", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/#cors");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("dark mode");
  await page.getByRole("option", { name: "Dark mode" }).click();
  expect(await background(page)).toBe(DARK);
});

test("the list of tools is light in light mode, and can be read", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/#json");
  const bar = page.locator("#side, #top").filter({ visible: true }).first();
  await expect(bar).toHaveCSS("background-color", "rgb(227, 227, 231)");
  await expectAccessible(page);
});
