import { readFile } from "node:fs/promises";
import { gunzipSync, gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { expectAccessible } from "./helpers.js";

test("compresses a text and opens it again", async ({ page }) => {
  await page.goto("/#gzip");
  const text = page.getByRole("textbox", { name: "Text" });
  await text.fill("hello ".repeat(100));
  await expect(page.locator("pre").first()).toHaveText(/^600 → \d+ bytes \(9\d(\.\d)?% less\)$/);
  const packed = await page.locator("pre").nth(1).textContent();
  expect(gunzipSync(Buffer.from(packed, "base64")).toString()).toBe("hello ".repeat(100));
  await expectAccessible(page);
  await page.getByRole("combobox", { name: "Action" }).selectOption("open");
  await text.fill(packed);
  await expect(page.locator("pre").first()).toHaveText("hello ".repeat(100), { useInnerText: true });
  await text.fill(packed.slice(0, 20));
  await expect(page.getByRole("status")).toContainText("damaged or cut");
});

test("opens a file made of several parts", async ({ page }) => {
  await page.goto("/#gzip");
  await page.getByRole("combobox", { name: "Action" }).selectOption("open");
  const buffer = Buffer.concat(["one\n", "two\n", ""].map((text) => gzipSync(text)));
  await page.locator("input[type=file]").setInputFiles({ name: "a.log.gz", mimeType: "application/gzip", buffer });
  await expect(page.locator("pre").first()).toHaveText("one\ntwo\n", { useInnerText: true });
});

test("compresses a file and opens another", async ({ page }) => {
  await page.goto("/#gzip");
  const save = async () => {
    const waiting = page.waitForEvent("download");
    await page.getByRole("button", { name: /^Download/ }).click();
    const download = await waiting;
    return [download.suggestedFilename(), await readFile(await download.path())];
  };
  const input = page.locator("input[type=file]");
  await input.setInputFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("one ".repeat(99)) });
  await expect(page.getByRole("textbox", { name: "Text" })).toBeHidden();
  const [name, packed] = await save();
  expect(name).toBe("a.txt.gz");
  expect(gunzipSync(packed).toString()).toBe("one ".repeat(99));
  await page.getByRole("combobox", { name: "Action" }).selectOption("open");
  const other = { name: "b.csv.gz", mimeType: "application/gzip", buffer: gzipSync("a,b\n1,2\n") };
  await input.setInputFiles(other);
  await expect(page.locator("pre").first()).toHaveText("a,b\n1,2\n");
  expect(await save()).toEqual(["b.csv", Buffer.from("a,b\n1,2\n")]);
});
