// The list of tools, at the side of a wide screen and in a window of its own on a narrow one.
import { expect, test } from "@playwright/test";
import * as tools from "../tools/index.js";
import { example, expectAccessible, isWide } from "./helpers.js";

test("hides the list and the help, and remembers it", async ({ page }) => {
  test.skip(!isWide(page), "There is no list at the side");
  await page.goto("/#json");
  const side = page.getByRole("navigation", { name: "Tools" });
  const json = side.getByRole("list").getByRole("link", { name: "JSON formatter" });
  await expect(json).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Control+b");
  await expect(json).toHaveCount(0);
  await expect(side.getByRole("button", { name: "Show the list of tools" })).toHaveAttribute("aria-expanded", "false");
  await page.reload();
  await expect(json).toHaveCount(0);
  await expectAccessible(page);
  await page.getByRole("button", { name: "Show the list of tools" }).click();
  await expect(json).toBeVisible();
  const help = page.getByRole("complementary", { name: "Help" });
  if (await help.isHidden()) await page.getByRole("button", { name: "Show the help" }).click();
  await expect(help).toBeVisible();
  await page.getByRole("button", { name: "Hide the help" }).click();
  await expect(help).toBeHidden();
  await page.goto("/#uuid");
  await expect(help).toBeHidden();
});

test("does not move the list of tools when a tool opens", async ({ page }) => {
  test.skip(!isWide(page), "There is no list at the side");
  // Low enough to scroll.
  await page.setViewportSize({ width: 1280, height: 620 });
  await page.goto("/#json");
  const side = page.getByRole("navigation", { name: "Tools" });
  const group = (name) => side.getByRole("button", { name });
  const recent = group(/^Recent/);
  await expect(recent).toHaveAttribute("aria-expanded", "false");
  await group(/^Text/).click();
  const link = side.locator('#side-text a[href="#regex"]');
  const tree = side.locator(".tree");
  // The same with Recent closed and open, from the list, from the search and from a link in the page.
  for (const isRecentOpen of [false, true]) {
    if (isRecentOpen) {
      await recent.press("Enter");
      await expect(recent).toHaveAttribute("aria-expanded", "true");
    }
    const scroll = await tree.evaluate((element) => {
      element.scrollTop = 60;
      return element.scrollTop;
    });
    const place = await link.boundingBox();
    expect(scroll).toBeGreaterThan(0);
    const expectSame = async (what) => {
      expect(await link.boundingBox(), what).toEqual(place);
      expect(await tree.evaluate((element) => element.scrollTop), what).toBe(scroll);
    };
    for (const id of ["diff", "count", "regex"]) {
      await side.locator(`#side-text a[href="#${id}"]`).evaluate((element) => element.click());
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      await expectSame(id);
    }
    for (const id of ["color", "certificate", "sshKey", "imageConvert", "csp", "uuid", "jwt", "json"]) {
      await page.goto(`/#${id}`);
      if (await example(page).count()) await example(page).click();
      await expectSame(id);
    }
    await page.goto("/#");
    await expectSame("the start page");
  }
});

test("keeps each recent tool in its row, wherever it is opened from", async ({ page }) => {
  test.skip(!isWide(page), "There is no list at the side");
  for (const id of ["color", "csp", "uuid", "jwt", "json"]) {
    await page.goto(`/#${id}`);
    await expect(page.locator(`#side-recent a[href="#${id}"]`)).toHaveAttribute("aria-current", "page");
  }
  const side = page.getByRole("navigation", { name: "Tools" });
  const recent = side.getByRole("button", { name: /^Recent/ });
  await recent.press("Enter");
  await expect(side.locator("#side-recent li")).toHaveCount(5);
  const rows = side.locator("#side-recent a");
  // Finds and measures the rows in one step: the page can draw them again between two.
  const state = () =>
    page.evaluate(() => {
      const links = [...document.querySelectorAll("#side-recent a")];
      return links.map((link) => ({ hash: link.hash, top: link.getBoundingClientRect().top }));
    });
  const isOpen = (hash) =>
    expect(page.locator(`#side-recent a[href="${hash}"]`)).toHaveAttribute("aria-current", "page");
  const before = await state();
  const ways = [
    [2, () => rows.nth(2).click()],
    [1, () => rows.nth(1).click()],
    [4, () => page.goto(`/${before[4].hash}`)],
  ];
  for (const [row, open] of ways) {
    await open();
    await isOpen(before[row].hash);
    expect(await state()).toEqual(before);
  }
  // A new one takes the row of the one used longest ago, and the others stay.
  await page.goto("/#slug");
  await isOpen("#slug");
  const after = await state();
  const changed = after.filter(({ hash }, i) => hash !== before[i].hash);
  expect(changed.map(({ hash }) => hash)).toEqual(["#slug"]);
  expect(after.map(({ top }) => top)).toEqual(before.map(({ top }) => top));

  await page.reload();
  await expect(recent).toHaveAttribute("aria-expanded", "true");
  await side.getByRole("button", { name: "Clear the recent tools" }).click();
  await expect(side.locator("#side-recent li")).toHaveCount(0);
  await expect(recent).toBeFocused();
  await expectAccessible(page);
});

test("keeps the recent tools of the start page in their places", async ({ page }) => {
  test.skip(isWide(page), "They are in the list at the side");
  for (const id of ["json", "jwt", "uuid", "diff"]) {
    await page.goto(`/#${id}`);
    // Only the end of the address changes, so the tool before stays until the new one is drawn.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(tools[id].name.en);
  }
  await page.goto("/#");
  await expect(page).toHaveTitle("Pocketbench");
  const cards = page.getByRole("main").locator(".narrow a");
  const state = () =>
    cards.evaluateAll((all) => all.map(({ hash, offsetLeft, offsetTop }) => ({ hash, offsetLeft, offsetTop })));
  await expect(cards).toHaveCount(4);
  const before = await state();
  for (const i of [2, 1]) {
    await cards.nth(i).click();
    await expect(page).toHaveTitle(/ \| /);
    await page.goBack();
    await expect(page).toHaveTitle("Pocketbench");
    await expect(cards).toHaveCount(4);
    expect(await state()).toEqual(before);
  }
});

test("has the same list on a phone", async ({ page }) => {
  test.skip(isWide(page), "The list is at the side");
  await page.goto("/#json");
  const open = page.getByRole("banner").getByRole("button", { name: "Tools" });
  const list = page.getByRole("dialog", { name: "Tools" });
  await open.click();
  const recent = list.getByRole("button", { name: /^Recent/ });
  const entry = list.locator('#list-security a[href="#jwt"]');
  await expect(recent).toHaveAttribute("aria-expanded", "false");
  await list.getByRole("button", { name: /^Security/ }).click();
  const placeOf = (link) => link.evaluate(({ offsetTop, offsetHeight }) => ({ offsetTop, offsetHeight }));
  const place = await placeOf(entry);
  expect(place.offsetHeight).toBeGreaterThanOrEqual(44);
  await expectAccessible(page);
  await entry.click();
  await expect(list).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("JWT decoder");
  await open.click();
  expect(await placeOf(entry)).toEqual(place);
  await list.getByRole("button", { name: "Close" }).click();
  await expect(open).toBeFocused();
});

test("shows the tool on screen in the list when the page opens", async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize().width, height: 620 });
  await page.goto("/#pkce");
  if (!isWide(page)) await page.getByRole("button", { name: "Tools", exact: true }).click();
  const link = page.locator('.tree a[href="#pkce"][aria-current]').last();
  await expect(link).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => scrollY)).toBe(0);
});
