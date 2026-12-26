import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { expectAccessible } from "./helpers.js";

// The styles of this page. A browser does not read a value with var() until it uses it, so each one goes in its place.
const source = await readFile(new URL("../style.css", import.meta.url), "utf8");
const variables = Object.fromEntries(Array.from(source.matchAll(/(--[\w-]+): ([^;]+);/g), (match) => match.slice(1)));
const OWN_STYLES = source.replace(/var\((--[\w-]+)[^()]*\)/g, (_, name) => variables[name] ?? "1px");

// The texts that the tool refuses, or changes for the browser, each one with what happens.
const compare = (page, texts) =>
  page.evaluate(async (texts) => {
    const { format } = await import("./tools/css-format.js");
    const understood = (text) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(text);
      const rules = Array.from(sheet.cssRules, ({ cssText }) => cssText).join("\n");
      // Browsers keep the text of this condition as it was written.
      return rules.replace(/@supports[^{]*/g, (condition) => condition.replace(/\s|\/\*.*?\*\//g, ""));
    };
    const different = [];
    let read = 0;
    for (const text of texts) {
      for (const tab of ["  ", null]) {
        let result;
        try {
          result = format(text, tab);
        } catch (error) {
          different.push([text, error.text?.en ?? String(error.stack)]);
          continue;
        }
        read++;
        const [before, after] = [understood(text), understood(result)];
        if (before === after) continue;
        const at = [...before].findIndex((character, i) => character !== after[i]);
        different.push([text.slice(0, 200), before.slice(at, at + 80), after.slice(at, at + 80)]);
      }
    }
    return { different, read };
  }, texts);

// Rules with random parts, spaces and comments in every place where they can go.
function randomRules(count) {
  let state = 9;
  const random = (limit) => {
    state = (state * 48271) % 2147483647;
    return state % limit;
  };
  const pick = (list) => list[random(list.length)];
  const gap = () => pick(["", "", " ", "\n", "/* c */", " /* c */ "]);
  const selectors = ["a", ".b", "*", ":hover", "::before", "[x=y]", "[x~='y z']", ":not(.c, a > b)", "#fff000", "&"];
  selectors.push(":nth-child(2n + 1)", ":nth-child(-n+3)", ":is(a,b)", ".\\31 0");
  const joins = ["", " ", ">", "+", "~", ",", " > ", " , "];
  const values = [
    "0.50px",
    "-0.5em",
    "+.5",
    "1e3",
    "red",
    "#ffcc00",
    "#FFCC0080",
    "calc(1px + 2px * 3)",
    "calc(1px - -2px)",
  ];
  values.push(
    "a",
    "'x  y'",
    "url(a.png)",
    'url( "a b" )',
    "rgb(0 0 0 / 50%)",
    "min(1px,2em)",
    "1px",
    "auto",
    "none",
    "50%",
  );
  const names = [
    "margin",
    "font",
    "color",
    "background",
    "grid-area",
    "content",
    "width",
    "transition",
    "opacity",
    "inset",
  ];
  const selector = () => {
    let text = pick(selectors);
    for (let i = random(4); i > 0; i--) text += gap() + pick(joins) + gap() + pick(selectors);
    return text;
  };
  const declaration = () => {
    let value = pick(values);
    for (let i = random(3); i > 0; i--) value += pick([" ", " , ", ",", "/", " / ", "  "]) + gap() + pick(values);
    return `${gap()}${pick(names)}${gap()}:${gap()}${value}${pick(["", "", "!important", " ! important"])}${gap()};`;
  };
  const rule = () => `${selector()}${gap()}{${declaration()}${declaration()}${gap()}}`;
  const atRules = [
    "@media (min-width :1px) and (max-width:9999px)",
    "@supports ( display:grid )",
    "@layer x",
    "@media print,screen",
  ];
  return Array.from({ length: count }, () =>
    random(4) ? rule() : `${pick(atRules)}${gap()}{${rule()}${gap()}${rule()}}`,
  );
}

test("the result is the same CSS for the browser", async ({ page }) => {
  await page.goto("/");
  const own = await compare(page, [OWN_STYLES]);
  expect(own).toEqual({ different: [], read: 2 });
  const random = await compare(page, randomRules(1500));
  expect(random.different).toEqual([]);
  expect(random.read).toBe(3000);
});

test("formats and minifies what someone pastes, and explains what is broken", async ({ page }) => {
  await page.goto("/#css");
  const text = page.getByRole("textbox", { name: "CSS" });
  await text.fill(".a>b{color:var(--x,  #ffffff);margin:0}");
  const result = page.locator("pre");
  await expect(result).toHaveText(".a > b {\n  color: var(--x, #ffffff);\n  margin: 0;\n}\n", { useInnerText: true });
  await page.getByRole("combobox", { name: "Result" }).selectOption("none");
  await expect(result).toHaveText(".a>b{color:var(--x,#fff);margin:0}");
  await expect(page.getByRole("heading", { name: "13% smaller" })).toBeVisible();
  await expectAccessible(page);
  await text.fill("a{}\nb{color:red");
  await expect(page.getByRole("status")).toHaveText("Line 2: This does not close.");
});
