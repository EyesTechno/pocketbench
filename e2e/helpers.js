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

// Draws an image in the page, with its left half in red and what `code` adds, and gives the bytes of its file.
export async function drawn(page, type, width, height, code = "") {
  const bytes = await page.evaluate(
    async ([type, width, height, code]) => {
      const canvas = Object.assign(document.createElement("canvas"), { width, height });
      const context = canvas.getContext("2d");
      context.fillStyle = "#c03010";
      context.fillRect(0, 0, width / 2, height);
      new Function("context", "width", "height", code)(context, width, height);
      const blob = await new Promise((done) => canvas.toBlob(done, type, 0.95));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    },
    [type, width, height, code],
  );
  return Buffer.from(bytes);
}

// The red, green, blue and alpha of some points of an image, given as [x, y].
export const colorsAt = (page, { bytes, type, width, height, points }) =>
  page.evaluate(
    async ({ bytes, type, width, height, points }) => {
      const image = new Image();
      image.src = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
      await image.decode();
      const context = Object.assign(document.createElement("canvas"), { width, height }).getContext("2d");
      context.drawImage(image, 0, 0, width, height);
      return points.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data]);
    },
    { bytes: [...bytes], type, width, height, points },
  );
