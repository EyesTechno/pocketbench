import { expect, test } from "@playwright/test";

test("puts a pasted query in order", async ({ page }) => {
  await page.goto("/?lang=en#sql");
  await page.locator("textarea").first().fill("select a,b from t where a=1 and b='x  y' order by a");
  const result = page.getByText("FROM t").first();
  await expect(result).toBeVisible();
  await expect(result).toContainText("SELECT\n  a,\n  b\nFROM t\nWHERE a = 1\n  AND b = 'x  y'\nORDER BY a", {
    useInnerText: true,
  });
  await page.getByLabel("Indentation").selectOption("none");
  await expect(page.getByText("SELECT a, b FROM t WHERE a = 1 AND b = 'x  y' ORDER BY a").first()).toBeVisible();
  await page.locator("textarea").first().fill("select 'a");
  await expect(page.getByText("A quote or a comment is not closed.").first()).toBeVisible();
});
