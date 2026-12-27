// The browser tests cover the way from HTML. These cover what Markdown needs to say the same.
import test from "node:test";
import assert from "node:assert/strict";
import { writeBlocks } from "../tools/markdown-blocks.js";

const piece = (what, ...marks) => ({ ...(typeof what === "string" ? { text: what } : what), marks });
const text = (...pieces) => ({ type: "text", pieces });
const plain = (words) => text(piece(words));
const list = (start, ...items) => ({ type: "list", start, items: items.map((blocks) => ({ blocks })) });
const write = (...blocks) => writeBlocks(blocks);

const strong = { kind: "strong" };
const em = { kind: "em" };
const link = (href, title) => ({ kind: "link", href, title });

test("a text keeps its meaning, with as few bars as possible", () => {
  const known = {
    "2 * 3 < 7, snake_case & C:\\dir": "2 * 3 < 7, snake_case & C:\\dir",
    "**no** _no_ `no` [no](no)": "\\*\\*no\\*\\* \\_no\\_ \\`no\\` \\[no](no)",
    "<b> &lt; \\*": "\\<b> \\&lt; \\\\\\*",
    "id <14c5.dfd@example-555>, <3 @ 5>": "id \\<14c5.dfd@example-555>, <3 @ 5>",
    "~5 min": "~5 min",
    "~~no~~": "\\~\\~no\\~\\~",
    "# no": "\\# no",
    "#yes": "#yes",
    "1. no": "1\\. no",
    1.5: "1.5",
    "- no": "\\- no",
    "> no": "\\> no",
    "---": "\\---",
    "https://example.com/a_b.": "https://example.com/a_b.",
    "https://example.com/_a_": "<https://example.com/_a_>",
  };
  for (const [words, markdown] of Object.entries(known)) assert.equal(write(plain(words)), markdown);
});

test("spaces go outside the marks, and marks that touch become one", () => {
  assert.equal(write(text(piece("a"), piece(" b ", strong), piece("c"))), "a **b** c");
  assert.equal(write(text(piece("a", strong), piece("b", strong))), "**ab**");
  assert.equal(write(text(piece("a", strong, em), piece(" b", strong))), "***a* b**");
  assert.equal(write(text(piece("a", strong), piece({ code: " b " }))), "**a** `b`");
});

test("uses a tag where asterisks would not work", () => {
  assert.equal(write(text(piece("a"), piece("(b)", strong), piece("c"))), "a<strong>(b)</strong>c");
  assert.equal(write(text(piece("a"), piece("b", strong), piece("c"))), "a**b**c");
  assert.equal(write(text(piece("H"), piece("2", { kind: "sub" }), piece("O"))), "H<sub>2</sub>O");
});

test("writes links and images", () => {
  assert.equal(write(text(piece("a]", link("/b c", 'd "e"')))), '[a\\]](/b%20c "d \\"e\\"")');
  assert.equal(write(text(piece("a", link("/b_(c)")))), "[a](/b_(c))");
  assert.equal(write(text(piece("a", link("/b)")))), "[a](/b%29)");
  assert.equal(write(text(piece("https://e.com", link("https://e.com")))), "<https://e.com>");
  assert.equal(write(text(piece("!"), piece("a", link("/b")))), "\\![a](/b)");
  assert.equal(write(text(piece({ image: { src: "/a.png", alt: "b", title: null } }))), "![b](/a.png)");
  assert.equal(write(text(piece({ image: { src: "/a.png", alt: "b\n\n- c", title: null } }))), "![b - c](/a.png)");
});

test("code gets more backticks than it has", () => {
  assert.equal(write(text(piece({ code: "a`b" }))), "``a`b``");
  assert.equal(write(text(piece({ code: "`" }))), "`` ` ``");
  assert.equal(write({ type: "code", language: "md", text: "```\na\n```" }), "````md\n```\na\n```\n````");
});

test("one line break stays in the paragraph, and two start another", () => {
  const isBreak = { isBreak: true };
  assert.equal(write(text(piece("a"), piece(isBreak), piece("- b"))), "a  \n\\- b");
  assert.equal(write(text(piece("a"), piece(isBreak), piece(" "), piece(isBreak), piece("b"))), "a\n\nb");
  assert.equal(write(text(piece(isBreak), piece("a"), piece(isBreak))), "a");
});

test("lists fit one inside another, and two in a row stay apart", () => {
  assert.equal(write(list(null, [plain("a"), list(1, [plain("b")])], [plain("c")])), "- a\n  1. b\n- c");
  assert.equal(write(list(9, [plain("a")], [plain("b"), plain("c")])), "9. a\n\n10. b\n\n    c");
  assert.equal(
    write(list(null, [plain("a")]), list(null, [plain("b")]), list(null, [plain("c")])),
    "- a\n\n* b\n\n- c",
  );
  // A list that does not start at 1 needs a blank line before it.
  assert.equal(write(list(null, [plain("a"), list(3, [plain("b")])])), "- a\n\n  3. b");
  assert.equal(write(list(null, [], [plain("a")])), "- a");
});

test("a U+2028 inside a text does not end its line", () => {
  const words = "a\u2028b";
  assert.equal(write({ type: "quote", blocks: [plain(words), plain("c")] }), `> ${words}\n>\n> c`);
  assert.equal(write(list(null, [plain(words)])), `- ${words}`);
});

test("quotes, headings and lines", () => {
  assert.equal(write({ type: "quote", blocks: [plain("a"), plain("b")] }), "> a\n>\n> b");
  assert.equal(write({ type: "heading", level: 2, blocks: [plain("C #")] }), "## C \\#");
  assert.equal(write({ type: "heading", level: 2, blocks: [] }, { type: "rule" }), "___");
});

test("a table has one line for each row", () => {
  const cell = (...blocks) => ({ blocks });
  const titles = [cell(plain("a|b")), cell()];
  const rows = [[cell(plain("c"), plain("d")), cell(list(null, [plain("e")], [plain("f")]))]];
  const table = write({ type: "table", titles, rows, sides: ["left", "right"] });
  assert.equal(table, "| a\\|b   |            |\n| ------ | ---------: |\n| c<br>d | - e<br>- f |");
});
