// What several of the browser tests do.
import { readFile } from "node:fs/promises";
import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";

// One pixel, in Base64.
export const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

export const isWide = (page) => page.viewportSize().width >= 900;
export const finder = (page) => page.getByRole("combobox", { name: "Find a tool" });
export const example = (page) => page.getByRole("button", { name: "Use an example" });

export async function expectAccessible(page, what) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations, what).toEqual([]);
}

export async function expectNoSideScroll(page, what) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow, what).toBeLessThanOrEqual(0);
}

// Presses the button that downloads a result, and returns the name and the bytes of the file.
export async function download(page, label) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: `Download: ${label}`, exact: true }).click(),
  ]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

export const allowClipboard = (context) => context.grantPermissions(["clipboard-read", "clipboard-write"]);
