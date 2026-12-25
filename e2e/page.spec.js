import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import * as tools from "../tools/index.js";

test("finds a tool and uses it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox").fill("json");
  await page.getByRole("link", { name: "JSON formatter" }).click();
  await page.getByLabel("JSON", { exact: true }).fill("[1]");
  await expect(page.locator("pre")).toHaveText("[\n  1\n]");
  await page.getByLabel("JSON", { exact: true }).fill("[1");
  await expect(page.getByRole("status")).toContainText("Not valid JSON");
  await expect(page.locator("pre")).toHaveCount(0);
});

test("remembers the language", async ({ page }) => {
  await page.goto("/#json");
  await page.getByLabel("Language").selectOption("es");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Formatear JSON");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});

test("keeps what was typed when the language changes", async ({ page }) => {
  await page.goto("/#base64");
  await page.getByLabel("Text", { exact: true }).fill("a?>");
  await page.getByLabel("Safe for URLs").check();
  await page.getByLabel("Language").selectOption("es");
  await expect(page.getByLabel("Texto", { exact: true })).toHaveValue("a?>");
  await expect(page.getByLabel("Apto para URL")).toBeChecked();
  await expect(page.locator("pre")).toHaveText("YT8-");
});

test("goes to the search with the keyboard", async ({ page }) => {
  await page.goto("/#base64");
  const text = page.getByLabel("Text", { exact: true });
  await text.pressSequentially("a/b");
  await expect(text).toHaveValue("a/b");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("searchbox")).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Base64");
  await page.keyboard.press("/");
  await expect(page.getByRole("searchbox")).toBeFocused();
  await expect(page.getByRole("searchbox")).toHaveValue("");
});

test("downloads a result", async ({ page }) => {
  await page.goto("/#json");
  await page.getByLabel("JSON", { exact: true }).fill('["ñ 🎉"]');
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download: Result" }).click()]);
  expect(file.suggestedFilename()).toBe("data.json");
  expect(await readFile(await file.path(), "utf8")).toBe('[\n  "ñ 🎉"\n]');
});

for (const [id, tool] of Object.entries(tools)) test(`${id} works and fits the screen`, async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`/#${id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(tool.name.en);
  if (tool.fields.some((f) => "example" in f)) await page.getByRole("button", { name: "Use an example" }).click();
  await expect(page.locator("pre").first()).not.toBeEmpty();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});
