import { expect, test } from "@playwright/test";
import { drawn, example, expectAccessible, expectNoSideScroll } from "./helpers.js";

test("shows how the page looks, with its image, and says if its size is good", async ({ page }) => {
  await page.goto("/#shareTags");
  await example(page).click();
  const cards = page.locator(".card");
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("example.comBread in one hour");
  await expect(cards.first().locator(".absent")).toHaveText("bread.jpg");

  const image = await drawn(page, "image/png", 300, 300);
  await page.locator("#field-picture").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: image });
  await expect(cards.first().getByRole("img", { name: "A round loaf" })).toBeVisible();
  await expect
    .poll(() =>
      cards
        .locator("img")
        .first()
        .evaluate((shown) => shown.naturalWidth),
    )
    .toBe(300);
  await expect(page.locator("pre").nth(1)).toContainText("With 300 × 300");
  await expect(page.locator("pre").first()).toContainText('og:image:width" content="300"');
  await expectNoSideScroll(page);
  await expectAccessible(page);
});

test("checks a page without running it or asking for its image", async ({ page }) => {
  const asked = [];
  page.on("request", (request) => request.url().includes("evil") && asked.push(request.url()));
  await page.goto("/#shareTags");
  await page.locator("#field-mode").selectOption("check");
  await expect(page.locator("#field-title")).toBeHidden();
  await page
    .locator("#field-html")
    .fill(
      '<title>&lt;img src=x onerror="window.ran=1"></title><meta property="og:image" content="https://evil.example/a.png">',
    );
  await expect(page.locator(".card strong").first()).toHaveText('<img src=x onerror="window.ran=1">');
  await expect(page.locator(".card .absent").first()).toHaveText("a.png");
  expect(await page.evaluate(() => window.ran)).toBeUndefined();
  expect(asked).toEqual([]);
});
