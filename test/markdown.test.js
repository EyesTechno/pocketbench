import test from "node:test";
import assert from "node:assert/strict";
import { markdown } from "../tools/index.js";

const run = async (text, breaks = false) => (await markdown.run({ text, breaks }, "en"))[0].value;

test("turns the Markdown that people write into HTML", async () => {
  assert.equal(await run("# A *b*\n\nc  \nd"), "<h1>A <em>b</em></h1>\n<p>c<br>d</p>");
  assert.equal(
    await run("- [x] a\n- b"),
    '<ul>\n<li><input checked="" disabled="" type="checkbox"> a</li>\n<li>b</li>\n</ul>',
  );
  assert.match(await run("| a |\n| --: |\n| 1 |"), /<td align="right">1<\/td>/);
  assert.equal(await run("```js\n1 < 2\n```"), '<pre><code class="language-js">1 &lt; 2\n</code></pre>');
  assert.equal(
    await run("~~a~~ `<b>` https://example.com"),
    '<p><del>a</del> <code>&lt;b&gt;</code> <a href="https://example.com">https://example.com</a></p>',
  );
});

test("keeps single line breaks only when asked", async () => {
  assert.equal(await run("a\nb"), "<p>a\nb</p>");
  assert.equal(await run("a\nb", true), "<p>a<br>b</p>");
});

test("has a limit", () => assert.rejects(run("a".repeat(500001)), /too long/));
