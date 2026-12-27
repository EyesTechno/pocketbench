import test from "node:test";
import assert from "node:assert/strict";
import tool from "../tools/pdf-pages.js";
import { readBytes } from "../tools/bytes.js";
import { openPdf } from "../tools/pdf-open.js";
import { readRanges } from "../tools/pdf-ranges.js";
import { Name, Reader, Ref, Text } from "../tools/pdf-values.js";
import { startingValues } from "./helpers.js";
import { sampleFile, threePages, writeSample } from "./pdf-samples.js";

const run = (files, values) => tool.run({ ...startingValues(tool.fields), ...values, files }, "en");
const labels = (results) => results.map(({ label }) => label.en);
const changesOf = (results) => results.find(({ label }) => label.en === "What changes")?.value ?? "";
const fail = (part) => (error) => error.message.includes(part) || error.text?.en.includes(part);
const latin1 = (bytes) => Buffer.from(bytes).toString("latin1");
const fromLatin1 = (text) => Uint8Array.from(Buffer.from(text, "latin1"));

const open = async ({ blob }) => openPdf(await readBytes(blob), "result.pdf");
const rootOf = (file) => file.dict(file.trailer.get("Root"));
const textsOf = (file) =>
  file.pages.map(({ dict }) => /\((.*)\)/.exec(latin1(file.get(dict.get("Contents")).bytes))[1]);
const turnsOf = (file) => file.pages.map(({ dict }) => dict.get("Rotate") ?? 0);
const fieldsOf = (file) =>
  file.list(file.dict(rootOf(file).get("AcroForm")).get("Fields")).map((ref) => file.dict(ref).get("T").bytes);

const one = () => sampleFile("one.pdf", threePages("one"));
const two = () => sampleFile("two.pdf", threePages("two"));

test("reads the values of a PDF", () => {
  const read = (text) => new Reader(fromLatin1(text)).read();
  assert.deepEqual(read("[1 -2.5 .5 true null 12 0 R 3 4]"), [1, -2.5, 0.5, true, null, new Ref(12), 3, 4]);
  assert.deepEqual(
    read("<</A#20B/C% a comment\n/D<4a4>>>"),
    new Map([
      ["A B", new Name("C")],
      ["D", new Text("J@")],
    ]),
  );
  assert.deepEqual(read("(a (b) \\) \\101\\n\\\nc\r\nd)"), new Text("a (b) ) A\nc\nd"));
});

test("reads ranges of pages, also backwards and open", () => {
  assert.deepEqual(readRanges("1-3, 8, 9-", 10), [[1, 2, 3], [8], [9, 10]]);
  assert.deepEqual(readRanges("3-1", 3), [[3, 2, 1]]);
  assert.deepEqual(readRanges("", 2), [[1, 2]]);
  assert.throws(() => readRanges("4", 3), fail("from 1 to 3"));
  assert.throws(() => readRanges("two", 3), fail('"two" is not a page'));
});

test("puts several files in one, by name, with their bookmarks and with a name for each field", async () => {
  const results = await run([two(), one()]);
  assert.equal(results[0].file, "joined.pdf");
  assert.equal(results.at(-1).value, "Pages 1-3: one.pdf\nPages 4-6: two.pdf");
  assert.equal(changesOf(results), "");
  const file = await open(results[0]);
  assert.deepEqual(textsOf(file), ["one 1", "one 2", "one 3", "two 1", "two 2", "two 3"]);
  assert.deepEqual(fieldsOf(file), ["field1", "field2", "field3", "field1_2", "field2_2", "field3_2"]);
  assert.equal(file.dict(rootOf(file).get("Outlines")).get("Count"), 4);
});

test("a link goes to the same page in its new place", async () => {
  const [result] = await run([one()], { pages: "3, 1" });
  const file = await open(result);
  const links = file.list(file.pages[1].dict.get("Annots")).map((ref) => file.dict(ref));
  const { id } = links.find((link) => link.has("Dest")).get("Dest")[0];
  assert.equal(id, file.pages[0].id);
});

test("a short address of the web gets the start that its document gives", async () => {
  const link = (address) => `<</Type/Annot/Subtype/Link/Rect[0 0 9 9]/A<</S/URI/URI(${address})>>>>`;
  const bytes = writeSample([
    "<</Type/Catalog/Pages 2 0 R/URI<</Base(https://example.com/docs/)>>>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1/MediaBox[0 0 300 200]>>",
    `<</Type/Page/Parent 2 0 R/Annots[4 0 R 5 0 R]>>`,
    link("./a.html"),
    link("https://example.org/b"),
  ]);
  for (const files of [[sampleFile("links.pdf", bytes)], [sampleFile("links.pdf", bytes), one()]]) {
    const [result] = await run(files);
    const file = await open(result);
    const links = file.list(file.pages[0].dict.get("Annots")).map((ref) => file.dict(file.dict(ref).get("A")));
    assert.deepEqual(
      links.map((action) => action.get("URI").bytes),
      ["https://example.com/docs/a.html", "https://example.org/b"],
    );
  }
});

test("nothing of the pages that are left out stays in the file", async () => {
  const results = await run([one()], { pages: "1" });
  assert.match(changesOf(results), /links to pages that are not here/);
  const file = await open(results[0]);
  assert.deepEqual(textsOf(file), ["one 1"]);
  assert.deepEqual(fieldsOf(file), ["field1"]);
  const everything = [...file.places.keys()].map((id) =>
    JSON.stringify(file.get(new Ref(id)), (_, value) => (value instanceof Map ? [...value] : value)),
  );
  assert.ok(everything.some((text) => text?.includes("value one 1")));
  assert.ok(!everything.some((text) => /value one [23]/.test(text)));
});

test("turns the chosen pages, and keeps the size that comes from their group", async () => {
  const file = await open((await run([one()], { turn: "90", turned: "2-" }))[0]);
  assert.deepEqual(turnsOf(file), [0, 90, 90]);
  assert.deepEqual(file.pages[2].dict.get("MediaBox"), [0, 0, 300, 200]);
});

test("splits in one document for each page or range", async () => {
  const pages = await run([one()], { result: "page" });
  assert.deepEqual(labels(pages).slice(0, 4), [
    "All of them, in a ZIP",
    "one-pages-1.pdf",
    "one-pages-2.pdf",
    "one-pages-3.pdf",
  ]);
  const ranges = await run([one()], { result: "range", pages: "3, 1-2" });
  assert.deepEqual(textsOf(await open(ranges[1])), ["one 3"]);
  assert.deepEqual(textsOf(await open(ranges[2])), ["one 1", "one 2"]);
});

test("reads a file whose index is wrong, or that has something before", async () => {
  const text = latin1(threePages("one"));
  const damaged = [text.replace(/startxref\n\d+/, "startxref\n7"), `HTTP/1.1 200 OK\n\n${text}`];
  for (const bytes of damaged.map(fromLatin1)) {
    const results = await run([sampleFile("a.pdf", bytes)]);
    assert.deepEqual(textsOf(await open(results[0])), ["one 1", "one 2", "one 3"]);
    assert.equal(changesOf(results), "");
  }
});

test("says that a part is missing", async () => {
  const cut = fromLatin1(latin1(threePages("one")).split("5 0 obj")[0]);
  const results = await run([sampleFile("a.pdf", cut)]);
  assert.match(changesOf(results), /damaged/);
  assert.deepEqual((await open(results[0])).pages.length, 2);
});

test("says what to do with what it cannot open", async () => {
  await assert.rejects(run([]), fail("Choose a PDF"));
  await assert.rejects(run([sampleFile("a.pdf", fromLatin1("hello"))]), fail("a.pdf is not a PDF"));
  await assert.rejects(run([sampleFile("a.pdf", fromLatin1("%PDF-1.4\n"))]), fail("Download it again"));
  const locked = threePages("one", "/Encrypt<</Filter/Standard/O(a)/U(b)/P -4>>");
  await assert.rejects(run([sampleFile("a.pdf", locked)]), fail("Save a copy without protection"));
  await assert.rejects(run([one()], { pages: "1, 1" }), fail("Page 1 is twice"));
});
