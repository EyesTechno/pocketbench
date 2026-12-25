import { test, expect } from "@playwright/test";

test("stops a slow regular expression and keeps working", async ({ page }) => {
  await page.goto("/#regex");
  await page.getByLabel("Expression").fill("(a+)+$");
  await page.getByLabel("Text", { exact: true }).fill(`${"a".repeat(50)}!`);
  // The page answers while the expression runs.
  await page.getByLabel("Flags").fill("gi");
  await expect(page.getByRole("status")).toContainText("Stopped after 2 seconds");
  await page.getByLabel("Expression").fill("a+");
  await expect(page.locator("pre")).toContainText("0-50");
});
