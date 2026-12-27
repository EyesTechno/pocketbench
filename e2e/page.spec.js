import { expect, test } from "@playwright/test";
import * as tools from "../tools/index.js";
import { expectAccessible, expectNoSideScroll, finder, isWide } from "./helpers.js";

const marked = (page) => page.locator("#found [aria-selected=true]");

test("finds a tool and uses it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Find a tool" }).click();
  await finder(page).fill("json");
  await page.getByRole("option", { name: /^JSON formatter/ }).click();
  await page.getByLabel("JSON", { exact: true }).fill("[1]");
  await expect(page.locator("pre")).toHaveText("[\n  1\n]");
  await page.getByLabel("JSON", { exact: true }).fill("[1");
  await expect(page.getByRole("status")).toContainText("Not valid JSON");
  await expect(page.locator("pre")).toHaveCount(0);
});

test("explains that a text has too many levels", async ({ page }) => {
  await page.goto("/#looseJson");
  await page.getByLabel("Language").selectOption("es");
  await page.locator("#field-text").fill("[".repeat(100000));
  await expect(page.getByRole("status")).toContainText("demasiados niveles");
});

test("remembers the language", async ({ page }) => {
  await page.goto("/#json");
  await page.getByLabel("Language").selectOption("es");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Formatear JSON");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});

test("keeps what was typed when the language changes", async ({ page }) => {
  await page.goto("/#base64");
  await page.getByLabel("Text", { exact: true }).fill("a?>");
  await page.getByLabel("Safe for URLs").check();
  await page.getByLabel("Language").selectOption("es");
  await expect(page.getByLabel("Texto", { exact: true })).toHaveValue("a?>");
  await expect(page.getByLabel("Apto para URL")).toBeChecked();
  await expect(page.locator("pre")).toHaveText("YT8-");
});

test("goes to the search with the keyboard", async ({ page }) => {
  await page.goto("/#base64");
  const text = page.getByLabel("Text", { exact: true });
  await text.pressSequentially("a/b");
  await expect(text).toHaveValue("a/b");
  await page.keyboard.press("Control+k");
  await expect(finder(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#field-text")).toBeFocused();
  await page.getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("/");
  await expect(finder(page)).toBeFocused();
  await expect(finder(page)).toHaveValue("");
  await expectAccessible(page);
  await page.keyboard.type("zzzz");
  await expect(page.getByText("No tool matches.")).toBeVisible();
  await finder(page).fill("cmyk to rgb");
  await expect(page.getByText("These are the closest.")).toBeVisible();
  await expect(marked(page)).toContainText("Color converter");
  await finder(page).fill("json");
  await expect(marked(page)).toContainText("JSON");
  const options = page.locator("#found [role=option]");
  const second = await options.nth(1).textContent();
  await page.keyboard.press("ArrowDown");
  await expect(marked(page)).toHaveText(second);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(marked(page)).toHaveText(await options.last().textContent());
  // Escape closes it even with a text, and so does going back.
  await page.keyboard.press("Escape");
  await expect(page.locator("#finder")).toBeHidden();
  await page.goto("/#json");
  await page.keyboard.press("Control+k");
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Base64");
  await expect(page.locator("#finder")).toBeHidden();
});

test("moves the focus to the new page", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("main")
    .getByRole("link", { name: /^Base64 Encode/ })
    .press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Base64" })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Pocketbench" })).toBeFocused();
  // Someone who chooses with the keyboard wants to write.
  await page.keyboard.press("/");
  await page.keyboard.type("base64");
  await page.keyboard.press("Enter");
  await expect(page.locator("#field-text")).toBeFocused();
});

for (const colorScheme of ["light", "dark"]) {
  test(`has no accessibility problems on the list, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await expectAccessible(page);
  });
}

test("offers every tool, by category", async ({ page }) => {
  const total = Object.keys(tools).length;
  await page.goto("/");
  await expect(page.getByText(`${total} tools.`)).toBeVisible();
  const all = page.getByRole("main").locator("details");
  await all.filter({ hasText: "Dates and time" }).locator("summary").click();
  await expect(all.getByRole("link", { name: "Week number" })).toBeVisible();
  await expect(all.locator("a")).toHaveCount(total);
  await page.keyboard.press("/");
  await expect(page.locator("#found [role=option] strong")).toHaveCount(total + 3); // And three actions.
});

test("keeps favourites at the top", async ({ page }) => {
  await page.goto("/#json");
  const star = page.getByRole("button", { name: "Favourite", exact: true });
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await page.goto("/");
  await page.reload();
  const list = page.getByRole("main").getByRole("list").first();
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("Favourites");
  await expect(list.getByRole("link")).toHaveText([/^JSON formatter/]);
  await list.getByRole("link").click();
  await star.click();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Favourites" })).toHaveCount(0);
});

test("keeps what was typed in each tool, and only in memory", async ({ page }) => {
  await page.goto("/#json");
  await page.locator("#field-text").fill('["private"]');
  await page.locator("#field-indent").selectOption("0");
  await page.goto("/#uuid");
  // Changing the tool closes the search, so it has to be on screen before the search opens.
  await expect(page.locator("h1")).toHaveText("UUID generator");
  // The previous tool is the first one in the search.
  await page.keyboard.press("Control+k");
  await expect(marked(page)).toContainText("JSON formatter");
  await page.keyboard.press("Enter");
  await expect(page.locator("#field-text")).toHaveValue('["private"]');
  await expect(page.locator("pre")).toHaveText('["private"]');
  const remembered = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href, history.state]),
  );
  expect(remembered).not.toContain("private");
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.locator("#field-text")).toHaveValue("");
  await page.locator("#field-text").fill("[2]");
  await page.reload();
  await expect(page.locator("#field-text")).toHaveValue("");
});

test("sends a result to another tool, and gives back what was there", async ({ page }) => {
  await page.goto("/#base64");
  await page.locator("#field-text").fill("mine");
  await page.goto("/#json");
  await page.locator("#field-text").fill("[1]");
  await page.getByRole("button", { name: "Send to another tool: Result" }).click();
  const search = page.getByRole("combobox", { name: "Send this result to" });
  // A result with several lines does not fit in a field of one, and a file is not a text.
  await search.fill("color converter");
  await expect(page.getByText("No tool matches.")).toBeVisible();
  await search.fill("file hash");
  await expect(page.getByRole("option", { name: /^File hash/ })).toHaveCount(0);
  await search.fill("base64");
  await page.getByRole("option", { name: /^Base64 ?Encode/ }).click();
  await expect(page.locator("#field-text")).toHaveValue("[\n  1\n]");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#field-text")).toHaveValue("mine");
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("says which tools can open a text", async ({ page }) => {
  await page.goto("/");
  const field = page.getByLabel("Paste a text or drop a file to see which tools can open it");
  await field.fill("SGVsbG8sIHdvcmxkIQ==");
  await page.getByRole("group", { name: "Open it with" }).getByRole("button", { name: "Base64" }).click();
  await expect(page.locator("#field-mode")).toHaveValue("decode");
  await expect(page.locator("pre")).toHaveText("Hello, world!");
});

test("resizes the panels with the keyboard and the pointer, and remembers it", async ({ page }) => {
  test.skip(!isWide(page), "The panels are one under the other");
  const bar = page.getByRole("separator", { name: "Resize the panels" });
  const form = page.locator("form");
  const directions = [
    ["json", "width"],
    ["diff", "height"],
  ];
  for (const [id, side] of directions) {
    const formSize = async () => (await form.boundingBox())[side];
    await page.goto(`/#${id}`);
    const start = await formSize();
    await bar.press("ArrowRight");
    await expect(bar).toHaveAttribute("aria-valuenow", "52");
    expect(await formSize()).toBeGreaterThan(start);
    const { x, y, width, height } = await bar.boundingBox();
    const middle = { x: x + width / 2, y: y + height / 2 };
    await page.mouse.move(middle.x, middle.y);
    await page.mouse.down();
    await page.mouse.move(middle.x - 100, middle.y - 60);
    await page.mouse.up();
    const small = await formSize();
    expect(small).toBeLessThan(start);
    await page.reload();
    expect(await formSize()).toBeCloseTo(small, 0);
    await bar.press("Home");
    await expect(bar).toHaveAttribute("aria-valuenow", "20");
    await bar.dblclick();
    await expect(bar).toHaveAttribute("aria-valuenow", "50");
  }
});

test("shows the text and its result at once, without scrolling the page", async ({ page }) => {
  const long = JSON.stringify(Array.from({ length: 200 }, (_, i) => i));
  await page.goto("/#json");
  await page.locator("#field-text").fill(long);
  await expect(page.locator("#field-text")).toBeInViewport({ ratio: 0.9 });
  await expect(page.getByRole("button", { name: "Copy: Result" })).toBeInViewport({ ratio: 1 });
  if (isWide(page)) {
    const overflow = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    expect(overflow).toBeLessThanOrEqual(0);
  }
});

test("lists the examples of the help", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto("/#cron");
  await page.getByRole("complementary").getByRole("button", { name: "Every 15 minutes" }).click();
  await expect(page.locator("#field-text")).toHaveValue("*/15 * * * *");
  await expect(page.locator("pre").first()).not.toBeEmpty();
});

test("fits a window at 200% zoom and a very wide one", async ({ page }) => {
  // Zoom leaves the page half of its width and height.
  const sizes = [
    [640, 360],
    [960, 400],
    [1000, 700],
    [2560, 1300],
  ];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const id of ["", "json", "diff", "password"]) {
      await page.goto(`/#${id}`);
      await expectNoSideScroll(page, `${id} at ${width}`);
      const last = page.locator(id ? "form .foot" : "main details").last();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport();
    }
  }
});

test("links to related tools", async ({ page }) => {
  await page.goto("/#color");
  if (await page.getByRole("complementary").isHidden()) {
    await page.getByRole("button", { name: "Show the help" }).click();
  }
  const related = page.getByRole("navigation", { name: "Related tools" }).getByRole("link");
  await related.getByText("Contrast checker").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Contrast checker");
  await expect(related).toHaveText(["Color converter", "Colors of an image", "Color scale"]);
});

test("opens the first result with Enter", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("/");
  await finder(page).fill("guid");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("UUID");
});

test("each category of the list has its number after its name", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const overlaps = await page.locator(".tree .title > :first-child").evaluateAll((titles) =>
    titles
      .filter((title) => {
        const [name, total] = title.children;
        // The letters can take more room than their box.
        const letters = document.createRange();
        letters.selectNodeContents(name);
        return total.getBoundingClientRect().left < letters.getBoundingClientRect().right;
      })
      .map((title) => title.textContent),
  );
  expect(overlaps).toEqual([]);
});
