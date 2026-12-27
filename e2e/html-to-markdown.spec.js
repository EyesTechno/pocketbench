import { expect, test } from "@playwright/test";
import { expectNoSideScroll } from "./helpers.js";

const out = (page) => page.locator("pre").first();

async function convert(page, html) {
  await page.locator("#field-text").fill(html);
  await expect(page.locator("#status")).toBeEmpty();
  return out(page).textContent();
}

const CASES = {
  "marks and links": [
    '<p>A <b>bold <i>and italic</i></b> <a href="https://example.com/?a=1&amp;b=2" title="T">link</a>,<br>x<sup>2</sup></p>',
    'A **bold *and italic*** [link](https://example.com/?a=1&b=2 "T"),  \nx<sup>2</sup>',
  ],
  "links inside code": [
    '<p><code>Vec&lt;<span><a href="/t">T</a></span>, <a href="/a">A</a>&gt;</code> and <code><a href="/b">b</a></code></p>',
    "`Vec<`[`T`](/t)`,` [`A`](/a)`>` and [`b`](/b)",
  ],
  "a link around blocks": ['<a href="/a"><h3>Title</h3><p>Text</p></a>', "### [Title](/a)\n\n[Text](/a)"],
  "tasks and a list without its item": [
    '<ul><li><input type="checkbox" checked> a</li><li><input type="checkbox"> b</li><ul><li>c</li></ul></ul>',
    "- [x] a\n- [ ] b\n  - c",
  ],
  "code with its language": [
    '<div class="highlight-source-js"><pre>if (a &lt; b) {<br>  c()\n}\n</pre></div><pre><div>a</div><div>b</div></pre>',
    "```js\nif (a < b) {\n  c()\n}\n```\n\n```\na\nb\n```",
  ],
  "cells that take several places": [
    '<table><tr><td rowspan="2">a</td><td colspan="2">b</td></tr><tr><td>c</td><td align="right">d</td></tr></table>',
    "|     |     |     |\n| --- | --- | --- |\n| a   | b   |     |\n|     | c   | d   |",
  ],
  "a table that only places things": [
    "<table><tr><td><h1>a</h1><table><tr><th>b</th><th>c</th></tr></table></td></tr></table>",
    "# a\n\n| b   | c   |\n| --- | --- |",
  ],
  "terms and folded parts": [
    "<dl><dt>a</dt><dd>b</dd></dl><details><summary>c</summary>d</details>",
    "**a**\n\nb\n\n**c**\n\nd",
  ],
  "what Markdown does not have": [
    '<style>a{}</style><script>alert(1)</script><p hidden>x</p><a href="javascript:alert(1)">a</a><button>Copy</button>',
    "a",
  ],
  "a text copied from Google Docs": [
    '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal"><p><span style="font-weight:700">a</span>' +
      '<span style="font-weight:400"> b</span></p></b>',
    "**a** b",
  ],
};

test("keeps what Markdown can say", async ({ page }) => {
  await page.goto("/#htmlToMarkdown");
  for (const [name, [html, markdown]] of Object.entries(CASES)) {
    expect(await convert(page, html), name).toBe(markdown);
  }
});

test("reads a page without running it or asking for anything", async ({ page }) => {
  const asked = [];
  page.on("request", (request) => request.url().includes("evil") && asked.push(request.url()));
  await page.goto("/#htmlToMarkdown");
  const markdown = await convert(
    page,
    '<img src="https://evil.example/a.png" onerror="window.ran = 1"><img src=x onerror="window.ran = 1">',
  );
  expect(markdown).toBe("![](https://evil.example/a.png)![](x)");
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.ran)).toBeUndefined();
  expect(asked).toEqual([]);
  await expectNoSideScroll(page);
});

test("a very deep or long document does not break the page", async ({ page }) => {
  await page.goto("/#htmlToMarkdown");
  expect(await convert(page, `${"<div>".repeat(5000)}deep`)).toBe("deep");
  const many = await convert(page, `<p>${"<b>a</b> <i>b</i> ".repeat(20000)}</p>`);
  expect(many).toHaveLength("**a** *b* ".length * 20000 - 1);
  await page.locator("#field-text").fill("<p> </p>");
  await expect(page.locator("#status")).toContainText("no text to convert");
});

// Pastes with the keys. The browser gives both ways of writing the same text.
const paste = (page, plain, html) =>
  page.locator("#field-text").evaluate(
    (field, [plain, html]) => {
      field.focus();
      field.select();
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", plain);
      clipboardData.setData("text/html", html);
      // Firefox leaves out the data of an event that a page makes.
      const event = new Event("paste", { bubbles: true, cancelable: true });
      field.dispatchEvent(Object.assign(event, { clipboardData }));
      return event.defaultPrevented;
    },
    [plain, html],
  );

test("takes the format of a text that someone pastes", async ({ page }) => {
  await page.goto("/#htmlToMarkdown");
  await paste(page, "Hello", "<h1>Hello</h1>");
  await expect(out(page)).toHaveText("# Hello");
  // The code of a page, copied from an editor that also gives its colors, is what matters.
  expect(await paste(page, "<p>a</p>", '<span style="color:red">&lt;p&gt;</span>')).toBe(false);
});

test("the button takes the format too", async ({ page }) => {
  await page.addInitScript(() => {
    const contents = { "text/plain": "Hello", "text/html": "<h1>Hello</h1>" };
    const item = {
      types: Object.keys(contents),
      getType: async (type) => new Blob([contents[type]], { type }),
    };
    navigator.clipboard.read = async () => [item];
  });
  await page.goto("/#htmlToMarkdown");
  await page.getByRole("button", { name: /^Paste/ }).click();
  await expect(out(page)).toHaveText("# Hello");
});
