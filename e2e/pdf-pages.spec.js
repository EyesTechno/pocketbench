import { expect, test } from "@playwright/test";
import { sampleFile, threePages } from "../test/pdf-samples.js";
import { download, expectAccessible, expectNoSideScroll } from "./helpers.js";

const upload = async (name, bytes) => {
  const file = sampleFile(name, bytes);
  return { name, mimeType: file.type, buffer: Buffer.from(await file.arrayBuffer()) };
};

test("joins two PDF files, and turns one page", async ({ page }) => {
  await page.goto("/#pdfPages");
  const files = [await upload("b.pdf", threePages("two")), await upload("a.pdf", threePages("one"))];
  await page.locator("#field-files").setInputFiles(files);
  await expect(page.locator("main")).toContainText("Pages 1-3: a.pdf");
  await expect(page.locator("main")).toContainText("Pages 4-6: b.pdf");
  await page.getByRole("combobox", { name: "Turn" }).selectOption("90");
  await page.getByRole("textbox", { name: "Pages to turn" }).fill("2");
  await page.getByRole("textbox", { name: "Pages, in the order" }).fill("2, 4");
  await expect(page.locator("main")).toContainText("2 pages, ");
  await expect(page.locator("main")).toContainText("links to pages that are not here");
  const { name, bytes } = await download(page, "PDF");
  expect(name).toBe("joined.pdf");
  expect(bytes.toString("latin1").startsWith("%PDF-1.7")).toBe(true);
  await expectNoSideScroll(page, "PDF pages");
  await expectAccessible(page, "PDF pages");
});

test("splits a PDF, and says what to do with a protected one", async ({ page }) => {
  await page.goto("/#pdfPages");
  await page.locator("#field-files").setInputFiles([await upload("a.pdf", threePages("one"))]);
  await page.getByRole("combobox", { name: "Result" }).selectOption("page");
  const { name, bytes } = await download(page, "All of them, in a ZIP");
  expect(name).toBe("a-pages.zip");
  expect(bytes.toString("latin1")).toContain("a-pages-3.pdf");
  const locked = threePages("one", "/Encrypt<</Filter/Standard/O(a)/U(b)/P -4>>");
  await page.locator("#field-files").setInputFiles([await upload("locked.pdf", locked)]);
  await expect(page.locator("main")).toContainText("Save a copy without protection");
});
