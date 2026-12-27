import test from "node:test";
import assert from "node:assert/strict";
import { dataUrl } from "../tools/index.js";

const run = (text) => Object.fromEntries(dataUrl.run({ text }, "en").map((r) => [r.label.en, r.value]));

test("reads the examples of RFC 2397", () => {
  assert.deepEqual(run("data:,A%20brief%20note"), {
    Type: "text/plain;charset=US-ASCII",
    "Written as": "Text with % codes",
    "Size of the content": "12 bytes",
    "Size of the address": "22 bytes",
    Content: "A brief note",
  });
  const gif = run(
    "data:image/gif;base64,R0lGODdhMAAwAPAAAAAAAP///ywAAAAAMAAwAAAC8IyPqcvt3wCcDkiLc7C0qwyGHhSWpjQu5yqmCYsapyuvUUlvONmOZtfzgFzByTB10QgxOR0TqBQejhRNzOfkVJ+5YiUqrXF5Y5lKh/DeuNcP5yLWGsEbtLiOSpa/TPg7JpJHxyendzWTBfX0cxOnKPjgBzi4diinWGdkF8kjdfnycQZXZeYGejmJlZeGl9i2icVqaNVailT6F5iJ90m6mvuTS4OK05M0vDk0Q4XUtwvKOzrcd3iq9uisF81M1OIcR7lEewwcLp7tuNNkM3uNna3F2JQFo97Vriy/Xl4/f1cf5VWzXyym7PHhhx4dbgYKAAA7",
  );
  assert.equal(gif.Type, "image/gif");
  assert.match(gif["First bytes"], /^47 49 46 38 37 61 .* …$/);
});

test("reads text in any form", () => {
  assert.equal(run("data:text/plain;charset=utf-8;base64,w7Eg8J+OiQ==").Content, "ñ 🎉");
  assert.equal(run("data:text/plain;charset=utf-8,ñ%20%F0%9F%8E%89 100% %zz").Content, "ñ 🎉 100% %zz");
  assert.equal(run("DATA:;charset=utf-8,a").Type, "text/plain;charset=utf-8");
  assert.equal(run("data:text/html,<b>1,2</b>").Content, "<b>1,2</b>");
  assert.equal(run("data:text/plain;base64,YQ%3D%3D").Content, "a");
  assert.equal(run("data:,").Content, "(empty)");
  assert.equal(run("data:,a%23b#c").Content, "a#b");
});

test("accepts what CSS wraps around it", () => {
  for (const text of ['url("data:,a")', "url( 'data:,a' )", "url(data:,a)", '"data:,a"', "data:,\na"]) {
    assert.equal(run(text).Content, "a", text);
  }
});

test("finds the type of plain Base64 and offers the file", async () => {
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  assert.equal(run(png).Type, "image/png");
  assert.equal(run("aG9sYQ").Type, "text/plain");
  assert.equal(run("/wD/").Type, "application/octet-stream");
  assert.match(run(`data:image/jpeg;base64,${png}`).Type, /^image\/jpeg, but the content is image\/png$/);
  const [image] = dataUrl.run({ text: `<img alt="a" src="data:image/png;base64,${png}">` }, "en");
  assert.equal(image.file, "file.png");
  assert.equal(Buffer.from(await image.blob.arrayBuffer()).toString("base64"), png);
});

test("handles a large address and explains mistakes", () => {
  assert.equal(run(`data:application/zip;base64,${"AAAA".repeat(500000)}`)["Size of the content"], "1500000 bytes");
  assert.throws(() => run("http://a.com"), /neither Base64/);
  assert.throws(() => run("data:text/plain"), /comma/);
  assert.throws(() => run("data:;base64,%%%"), /not valid Base64/);
});

test("does not take another name of the same type for a mistake", () => {
  const typeOf = (type, bytes) => run(`data:${type};base64,${Buffer.from(bytes, "latin1").toString("base64")}`).Type;
  for (const [type, bytes] of [
    ["image/vnd.microsoft.icon", "\0\0\x01\0\x01\0"],
    ["image/jpg", "\xff\xd8\xff\xe0"],
    ["application/epub+zip", "PK\x03\x04"],
    ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "PK\x03\x04"],
    ["audio/mp3", "ID3\x04\0"],
    ["font/sfnt", "\0\x01\0\0"],
    ["image/heic", "\0\0\0\x18ftypmif1"],
  ]) {
    assert.equal(typeOf(type, bytes), type);
  }
  assert.equal(typeOf("image/png", "PK\x03\x04"), "image/png, but the content is application/zip");
  assert.equal(typeOf("text/csv", "BMI,height,weight\n21.5,1.80,70\n"), "text/csv");
});
