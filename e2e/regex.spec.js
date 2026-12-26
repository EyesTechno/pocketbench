import { test, expect } from "@playwright/test";

test("stops a slow regular expression and keeps working", async ({ page }) => {
  await page.goto("/#regex");
  // The "!" matches, but some engines quit before they reach it and say that nothing does.
  await page.getByRole("textbox", { name: "Expression" }).fill("(a+)+$|!");
  await page.getByLabel("Text", { exact: true }).fill(`${"a".repeat(50)}!`);
  // The page answers while the expression runs.
  await page.getByLabel("Flags").fill("gi");
  await expect(page.getByRole("status")).toContainText("This expression is too slow for this text");
  await page.getByRole("textbox", { name: "Expression" }).fill("a+");
  await expect(page.locator("pre")).toContainText("0-50");
});
