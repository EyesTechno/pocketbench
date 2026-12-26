import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const colorScheme of ["light", "dark"]) {
  test(`the open tool can be read with the pointer on it (${colorScheme})`, async ({ page, isMobile }) => {
    test.skip(isMobile || page.viewportSize().width < 700, "a phone has no pointer to leave on the list");
    await page.emulateMedia({ colorScheme });
    await page.goto("/#json");
    const current = page.locator(".tree [aria-current]:visible").first();
    const background = () => current.evaluate((link) => getComputedStyle(link).backgroundColor);
    const before = await background();

    await current.hover();

    expect(await background()).toBe(before);
    const { violations } = await new AxeBuilder({ page }).include(".tree").withRules(["color-contrast"]).analyze();
    expect(violations).toEqual([]);
  });
}
