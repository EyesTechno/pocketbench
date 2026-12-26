// The field to choose a country, in the tool of phone numbers.
import { expect, test } from "@playwright/test";
import { allowClipboard, expectAccessible, expectNoSideScroll } from "./helpers.js";

const field = (page, name = "Country") => page.getByRole("combobox", { name, exact: true });
const list = (page) => page.getByRole("listbox", { name: "Country" });
const marked = (page) => list(page).locator('[aria-selected="true"]');
const flag = (page) => page.locator(".flag");
const result = (page) => page.locator("pre");

const WARNING = "could be someone's, do not call them or send them messages";

test("chooses a country with the keyboard", async ({ page }) => {
  await page.goto("/#phones");
  await expect(field(page)).toHaveValue("United States");
  await expect(page.getByText("nobody has them")).toBeVisible();
  // There a number does not say whether it is a mobile.
  await expect(page.getByLabel("Kind")).toBeHidden();

  await field(page).focus();
  await expect(field(page)).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("ArrowDown");
  await expect(field(page)).toHaveAttribute("aria-expanded", "true");
  await expect(list(page).getByRole("option")).toHaveCount(245);
  await expect(marked(page)).toContainText("United States");
  await expect(marked(page)).toBeInViewport();

  await page.keyboard.type("españ");
  await expect(list(page).getByRole("option")).toHaveCount(1);
  await expect(page.getByText("1 country")).toBeVisible();
  await expect(marked(page)).toContainText("Spain");
  await expect(marked(page)).toContainText("+34");
  expect(await field(page).getAttribute("aria-activedescendant")).toBe(await marked(page).getAttribute("id"));
  await page.keyboard.press("Enter");

  await expect(list(page)).toBeHidden();
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue("Spain");
  await expect(result(page)).toContainText(/^\+34[67]/);
  await expect(page.getByText(WARNING)).toBeVisible();
  await page.getByLabel("Kind").selectOption("landline");
  await expect(result(page)).toContainText(/^\+34[89]/);
});

test("leaves the country as it was with Escape or by going away", async ({ page }) => {
  await page.goto("/#phones");
  await field(page).click();
  await page.keyboard.type("france");
  await page.keyboard.press("Escape");
  await expect(list(page)).toBeHidden();
  await expect(field(page)).toHaveValue("United States");
  await field(page).fill("zzzz");
  await expect(page.getByText("No country matches.")).toBeVisible();
  await field(page).press("Enter");
  await field(page).blur();
  await expect(field(page)).toHaveValue("United States");
  await expect(result(page)).toContainText("+1");
});

test("takes the country that someone wrote when they go to the next field", async ({ page }) => {
  await page.goto("/#phones");
  await field(page).fill("+351");
  await field(page).press("Tab");
  await expect(field(page)).toHaveValue("Portugal");
  await expect(result(page)).toContainText("+351");
});

test("chooses with a click, and remembers it", async ({ page, browserName }) => {
  if (browserName === "chromium") await allowClipboard(page.context());
  await page.goto("/#phones");
  await field(page).click();
  await field(page).fill("+44");
  await expect(list(page).getByRole("option").first()).toContainText("United Kingdom");
  await list(page).getByRole("option", { name: "Jersey" }).click();
  await expect(field(page)).toHaveValue("Jersey");
  await page.getByRole("button", { name: "Favourite", exact: true }).click();
  await page.reload();
  await expect(field(page)).toHaveValue("Jersey");

  // On the start page the warning goes with the numbers too.
  await page.goto("/");
  await page.getByRole("button", { name: "Generate and copy: Test phone numbers" }).click();
  await expect(page.locator(".quick")).toContainText("+44");
  await expect(page.locator(".quick").getByText(WARNING)).toBeVisible();
});

test.describe("in Spanish", () => {
  test.use({ locale: "es-ES" });

  test("starts with the country of the browser", async ({ page }) => {
    await page.goto("/#phones");
    await expect(field(page, "País")).toHaveValue("España");
    await expect(page.getByText("podrían ser de alguien, no llames ni les envíes mensajes")).toBeVisible();
    await field(page, "País").fill("united kingdom");
    await field(page, "País").press("Enter");
    await expect(field(page, "País")).toHaveValue("Reino Unido");
    await expect(page.getByText("ese país los reserva")).toBeVisible();
  });
});

test("shows the code where the system has no flags", async ({ page }) => {
  await page.addInitScript(() => {
    CanvasRenderingContext2D.prototype.fillText = () => {};
  });
  await page.goto("/#phones");
  await expect(flag(page)).toHaveText("US");
});

for (const colorScheme of ["light", "dark"]) {
  test(`is accessible and fits with the list open, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/#phones");
    await expectAccessible(page, "closed");
    await field(page).click();
    await expect(list(page)).toBeVisible();
    await expectAccessible(page, "open");
    await expectNoSideScroll(page);
    const { x, y, width, height } = await page.locator(".countries").boundingBox();
    const view = page.viewportSize();
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x + width).toBeLessThanOrEqual(view.width);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y + height).toBeLessThanOrEqual(view.height);
    await field(page).fill("zzzz");
    await expectAccessible(page, "without countries");
  });
}

test.describe("with a finger", () => {
  test.use({ hasTouch: true });

  test("chooses a country", async ({ page }) => {
    await page.goto("/#phones");
    await field(page).tap();
    await field(page).fill("ital");
    await list(page).getByRole("option", { name: "Italy" }).tap();
    await expect(field(page)).toHaveValue("Italy");
    await expect(result(page)).toContainText("+39");
  });
});

test("has only the countries of each tool", async ({ page }) => {
  await page.goto("/#iban");
  await field(page).fill("norw");
  await page.keyboard.press("Enter");
  await expect(field(page)).toHaveValue("Norway");
  await expect(result(page)).toContainText(/^NO\d{13}$/);
  await field(page).fill("japan");
  await expect(page.getByText("No country")).toBeVisible();

  await page.goto("/#addresses");
  await field(page).fill("antarctica");
  await expect(page.getByText("No country")).toBeVisible();
});

test("writes the addresses of a country with its letters or in Latin ones", async ({ page }) => {
  const continents = [];
  page.on("request", (request) => {
    const [, name] = /geonames\/([\w-]+)\.js/.exec(request.url()) ?? [];
    if (name && name !== "index") continents.push(name);
  });
  await page.goto("/#addresses");
  await expect(result(page)).toContainText(/, [A-Z]{2} \d{5}/);
  await expect(page.getByLabel("Letters")).toBeHidden();
  await field(page).fill("japan");
  await page.keyboard.press("Enter");
  await expect(result(page)).toContainText(/〒\d{3}-\d{4} .+丁目/);
  await page.getByLabel("Letters").selectOption("latin");
  await expect(result(page)).toContainText(/^9\d-\d+-\d+, [A-Z][\w-]+, /);
  // Each continent loads when someone needs it.
  expect(continents).toEqual(["north-america", "asia"]);
});

test("writes the addresses in Arabic from right to left", async ({ page }) => {
  await page.goto("/#addresses");
  await field(page).fill("egypt");
  await page.keyboard.press("Enter");
  await expect(result(page)).toContainText("شارع");
  await expect(result(page)).toHaveCSS("direction", "rtl");
  await field(page).fill("germany");
  await page.keyboard.press("Enter");
  await expect(result(page)).toHaveCSS("direction", "ltr");
});

for (const country of ["Egypt", "Thailand", "Papua New Guinea"]) {
  test(`fits and is accessible with the addresses of ${country}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/#addresses");
    await field(page).fill(country);
    await page.keyboard.press("Enter");
    await expect(field(page)).toHaveValue(country);
    await expect(result(page)).not.toContainText(/, [A-Z]{2} \d{5}/);
    await expectNoSideScroll(page);
    await expectAccessible(page, country);
  });
}
