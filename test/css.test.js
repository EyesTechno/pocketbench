import test from "node:test";
import assert from "node:assert/strict";
import { css } from "../tools/index.js";
import { split } from "../tools/css-split.js";
import { repeatableRandom } from "./helpers.js";

const format = (text, indent = "2") => css.run({ text, indent });
const minify = async (text) => (await format(text, "none"))[0].value;

test("puts each thing in its line", async () => {
  const source =
    "/* Cards */.card,.card>a:hover{margin:0 auto;color:red}@media (min-width:600px){.card{width:calc(100% - 2rem)}}";
  const lines = [
    "/* Cards */",
    ".card,",
    ".card > a:hover {",
    "  margin: 0 auto;",
    "  color: red;",
    "}",
    "",
    "@media (min-width: 600px) {",
    "  .card {",
    "    width: calc(100% - 2rem);",
    "  }",
    "}",
    "",
  ];
  assert.equal(await format(source), lines.join("\n"));
  assert.equal(await format(source, "tab"), lines.join("\n").replaceAll("  ", "\t"));
});

test("keeps the comments and the empty lines where they say something", async () => {
  const source = "a{color:red;/* beside */\n/* below */\nmargin:0;\n\n\npadding:0}\n/* next */\nb{top:0}";
  const lines = [
    "a {",
    "  color: red; /* beside */",
    "  /* below */",
    "  margin: 0;",
    "",
    "  padding: 0;",
    "}",
    "",
    "/* next */",
    "b {",
    "  top: 0;",
    "}",
    "",
  ];
  assert.equal(await format(source), lines.join("\n"));
});

test("keeps the lines of a value, and breaks a list that is too long", async () => {
  assert.equal(
    await format('a{grid-template-areas:\n"a b"\n      "c d"}'),
    'a {\n  grid-template-areas:\n    "a b"\n    "c d";\n}\n',
  );
  const long = ["opacity 200ms ease-in-out", "transform 200ms ease-in-out", "background-color 300ms ease-in-out"];
  assert.equal(await format(`a{transition:${long}}`), `a {\n  transition:\n    ${long.join(",\n    ")};\n}\n`);
});

test("minifies without joining what has to be apart", async () => {
  const cases = {
    "a :hover { }": "a :hover{}",
    "a > b + c ~ d , e {}": "a>b+c~d,e{}",
    "a{width:calc(1px + 2px)}": "a{width:calc(1px + 2px)}",
    "a{margin:1px/**/2px}": "a{margin:1px/**/2px}",
    "a{color:red ! important;}": "a{color:red!important}",
    "a{font:12px / 1.5 b , c}": "a{font:12px/1.5 b,c}",
    "a{color:#FFCC00;margin:0.50em -0.5em}": "a{color:#FC0;margin:.50em -.5em}",
    "#aabbcc{top:0}": "#aabbcc{top:0}",
    "@media screen and (min-width : 1px){a{top:0}}": "@media screen and (min-width:1px){a{top:0}}",
    "a:nth-child( 2n + 1 ){top:0}": "a:nth-child(2n + 1){top:0}",
    "/* x */a{top:0}/*! license */": "a{top:0}/*! license */",
    "@import 'a.css' ;\n@layer a , b;": "@import 'a.css';@layer a,b;",
    ".\\31 0 a{top:0}": ".\\31 0 a{top:0}",
    'a::after{content:"a  /* b */ ;}"}': 'a::after{content:"a  /* b */ ;}"}',
    "a{background:url( a.png )}": "a{background:url( a.png )}",
    "a{background:red, url( 'a b' )/* c */ ;/* d */}": "a{background:red,url('a b')}",
    "a{color /* c */ : red}": "a{color:red}",
    "a{grid-area:a //* c */ b}": "a{grid-area:a/b}",
  };
  for (const [text, expected] of Object.entries(cases)) assert.equal(await minify(text), expected);
});

test("does not touch the value of a custom property, which a script can read", async () => {
  const source = "a{--one:  { x : 1 ; y } ;--two: ;--three:0.5  #ffffff}";
  assert.equal(await format(source), "a {\n  --one: { x : 1 ; y };\n  --two: ;\n  --three: 0.5  #ffffff;\n}\n");
  assert.equal(await minify("a{--b:;}"), "a{--b: ;}");
});

test("reads nested rules, and declarations without a rule", async () => {
  assert.equal(await minify("a{top:0;&:hover{top:1px}> b{top:2px}}"), "a{top:0;&:hover{top:1px}>b{top:2px}}");
  assert.equal(await format("color:red;;margin:0"), "color: red;\nmargin: 0;\n");
});

test("says in which line the CSS is broken in place of guessing", async () => {
  const broken = {
    "a{\ntop:0": /Line 1: This does not close/,
    "a{top:0}\n}": /Line 2: This closes something/,
    "a{\ncontent:'x\n}": /Line 2: The quotes/,
    "a{b:(c]}": /does not close/,
    "a{}\n/* x": /Line 2: The comment/,
    "a{background:url(a b.png)}": /needs quotes/,
    // A browser drops the rule after each of these.
    "a{top:0};\nb{top:0}": /Line 1: This is outside any rule/,
    "a{top:0}\ncolor:red;\nb{top:0}": /Line 2: This is outside any rule/,
    "// x\na{}": /SCSS or Less/,
    ".a-#{$b}{}": /SCSS or Less/,
    "<!-- a{} -->": /HTML/,
    " ": /Paste some CSS/,
  };
  for (const [text, error] of Object.entries(broken)) await assert.rejects(format(text), error, text);
  await assert.rejects(format("a{".repeat(200) + "}".repeat(200)), /too many blocks/);
});

// The pieces that mean something, apart from the ; that nobody needs. An escape such as \31 can end in a space.
const read = (text) =>
  split(text)
    .filter(({ kind, value }) => kind !== "space" && kind !== "comment" && value !== ";")
    .map(({ value }) => value.trimEnd());

test("never loses a piece, whatever is in the CSS, and formatting twice changes nothing", async () => {
  const random = repeatableRandom(5);
  const pieces = ["a", ".b", "#c", ":d", " ", " ", ">", "+", "1px", "+2", "-n", "%", "*", "/", ",", "!", "~", "|"];
  pieces.push(
    "[x=y]",
    "f(",
    ")",
    "'s'",
    "/**/",
    "/* c */",
    "@m ",
    "{",
    "}",
    ";",
    ":",
    "\n",
    "é",
    "--v:",
    "&",
    ".5",
    "\\31 ",
  );
  let valid = 0;
  for (let round = 0; round < 3000; round++) {
    const text = `a{${Array.from({ length: 1 + random(12) }, () => pieces[random(pieces.length)]).join("")}}`;
    let result;
    try {
      result = await format(text);
    } catch (error) {
      assert.ok(error.text, `${JSON.stringify(text)}: ${error.stack}`);
      continue;
    }
    valid++;
    assert.deepEqual(read(result), read(text), JSON.stringify(text));
    assert.equal(await format(result), result, JSON.stringify(text));
    const small = await minify(text);
    assert.equal(await minify(small), small, JSON.stringify(text));
  }
  assert.ok(valid > 500, `only ${valid} were valid`);
});
