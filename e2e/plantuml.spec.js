import { expect, test } from "@playwright/test";
import { allowClipboard, example, expectAccessible, expectNoSideScroll } from "./helpers.js";

const editor = (page) => page.getByRole("textbox", { name: "PlantUML" });
const result = (page) => page.locator("pre").first();
const losses = (page) => page.locator("pre").last();

test("converts a diagram and says what it lost", async ({ page }) => {
  await page.goto("/#plantuml");
  await example(page).click();
  await expect(page.getByRole("heading", { name: "Mermaid: sequence diagram (lost: 2, see below)" })).toBeVisible();
  await expect(result(page)).toContainText("Customer->>Shop: pay the cart");
  await expect(losses(page)).toContainText("Line 17: legend right\nMermaid has no legend");
  await expectNoSideScroll(page);
  await expectAccessible(page);
  await editor(page).fill("!include shared.puml\nA -> B : hi");
  await expect(losses(page)).toContainText("Other files are not read");
});

test("copies the diagram in a Markdown block", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test read the clipboard");
  await allowClipboard(context);
  await page.goto("/#plantuml");
  await editor(page).fill("A -> B : hi");
  await page.getByLabel("Format").selectOption({ label: "Markdown block, for GitHub" });
  await page.getByRole("button", { name: "Copy: Markdown block: sequence diagram" }).click();
  await expect(page.getByRole("status")).toHaveText("Copied");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe("```mermaid\nsequenceDiagram\n  participant A\n  participant B\n  A->>B: hi\n```");
});

test("loads the converter only when it is used", async ({ page }) => {
  const asked = [];
  page.context().on("request", (request) => asked.push(request.url()));
  const converter = () => asked.filter((url) => url.includes("puml2mermaid"));
  await page.goto("/");
  await page.goto("/#plantuml");
  await expect(editor(page)).toBeVisible();
  expect(converter()).toEqual([]);
  await editor(page).fill("A -> B : hi");
  await expect(result(page)).toContainText("A->>B: hi");
});

test("stops with a line that it cannot read in time, and keeps working", async ({ page }) => {
  await page.goto("/#plantuml");
  await editor(page).fill(`${".".repeat(20000)}!`);
  // The page answers while the converter runs.
  await page.getByLabel("Format").selectOption("markdown");
  await expect(page.getByRole("status")).toContainText("Stopped after 5 seconds", { timeout: 15_000 });
  await editor(page).fill("A -> B : hi");
  await expect(result(page)).toContainText("A->>B: hi");
});
