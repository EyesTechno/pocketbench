import test from "node:test";
import assert from "node:assert/strict";
import { photoData } from "../tools/index.js";
import { readExif } from "../tools/exif.js";

// 8 × 16 pixels, on their side, taken in Madrid with a "Phone 3" and, in the JPEG, with a comment. Made with Pillow.
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/4QEsRXhpZgAATU0AKgAAAAgABwEPAAIAAAAFAAAAYgEQAAIAAAAIAAAAaAESAAMAAAABAAYAAAEyAAIAAAAUAAAAcAE7AAIAAAAEQWRhAIdpAAQAAAABAAAAhIglAAQAAAABAAAAvgAAAABBY21lAABQaG9uZSAzADIwMjY6MTI6MDEgMTA6MjA6MzAAAAKQAwACAAAAFAAAAKKkNAACAAAABwAAALYAAAAAMjAyNjoxMjowMSAxMDoyMDozMABMZW5zIFgAAAAEAAEAAgAAAAJOAAAAAAIABQAAAAMAAAD0AAMAAgAAAAJXAAAAAAQABQAAAAMAAAEMAAAAAAAAACgAAAABAAAAGgAAAAEAAAAuAAAAAQAAAAMAAAABAAAAKgAAAAEAAAANAAAAAf/+AAhzZWNyZXT/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAQAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDFoooryz7w/9k=",
  "base64",
);

const WEBP = Buffer.from(
  "UklGRnYBAABXRUJQVlA4WAoAAAAIAAAABwAADwAAVlA4ICwAAACQAQCdASoIABAAAsBMJaACdLoAA5gA/u5DH+5sc4twV/9tD/9aH/60P+lAAEVYSUYkAQAATU0AKgAAAAgABwEPAAIAAAAFAAAAYgEQAAIAAAAIAAAAaAESAAMAAAABAAYAAAEyAAIAAAAUAAAAcAE7AAIAAAAEQWRhAIdpAAQAAAABAAAAhIglAAQAAAABAAAAvgAAAABBY21lAABQaG9uZSAzADIwMjY6MTI6MDEgMTA6MjA6MzAAAAKQAwACAAAAFAAAAKKkNAACAAAABwAAALYAAAAAMjAyNjoxMjowMSAxMDoyMDozMABMZW5zIFgAAAAEAAEAAgAAAAJOAAAAAAIABQAAAAMAAAD0AAMAAgAAAAJXAAAAAAQABQAAAAMAAAEMAAAAAAAAACgAAAABAAAAGgAAAAEAAAAuAAAAAQAAAAMAAAABAAAAKgAAAAEAAAANAAAAAQ==",
  "base64",
);

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const run = async (bytes, name = "a.jpg", lang = "en") =>
  (await photoData.run({ files: [new File([bytes], name)] }, lang))[0];
const bytes = async ({ blob }) => Buffer.from(await blob.arrayBuffer());
const chunk = (name, data) =>
  Buffer.concat([Buffer.from([0, 0, 0, data.length]), Buffer.from(name), Buffer.from(data), Buffer.alloc(4)]);

test("shows what a photo tells and takes it out", async () => {
  for (const [photo, name] of [
    [JPEG, "a.jpg"],
    [WEBP, "a.webp"],
  ]) {
    const result = await run(photo, name);
    const clean = await bytes(result);
    assert.match(result.value, /Location: 40\.44611, -3\.70361\n- Taken: 2026-12-01 10:20:30/);
    assert.match(result.value, /Camera: Phone 3/);
    assert.equal(result.file, name.replace(".", "-clean."));
    for (const word of ["Phone", "Acme", "secret"]) assert.ok(!clean.includes(word), word);
    // Cleaning it again finds nothing, and the photo still knows which way up it goes.
    const again = await run(clean, name);
    assert.match(again.value, /^Clean/);
    assert.equal(again.blob, undefined);
    const at = clean.indexOf("MM\0*");
    assert.deepEqual(readExif(clean.subarray(at, at + 26)), { turn: 6 });
  }
});

test("tells the location of the phones that write it with signed numbers", async () => {
  const [FRACTION, SIGNED_FRACTION] = [5, 10];
  const photo = Buffer.from(JPEG);
  for (const tag of [2, 4]) {
    // The tag, its type and how many numbers: degrees, minutes and seconds.
    const at = photo.indexOf(Buffer.from([0, tag, 0, FRACTION, 0, 0, 0, 3]));
    photo[at + 3] = SIGNED_FRACTION;
  }
  assert.match((await run(photo)).value, /Location: 40\.44611, -3\.70361\n/);
});

test("does not touch the picture", async () => {
  const picture = (file) => file.subarray(file.indexOf(Buffer.from([255, 219])));
  assert.deepEqual(picture(await bytes(await run(JPEG))), picture(JPEG));
  const clean = await bytes(await run(WEBP, "a.webp"));
  const at = WEBP.indexOf("VP8 ");
  const size = WEBP.readUInt32LE(at + 4) + 8;
  assert.deepEqual(clean.subarray(clean.indexOf("VP8 "), clean.indexOf("VP8 ") + size), WEBP.subarray(at, at + size));
  assert.equal(clean.readUInt32LE(4), clean.length - 8);
});

test("finds a video after the photo and the texts of a PNG", async () => {
  const moving = await run(Buffer.concat([JPEG, Buffer.from("....ftypmp42")]));
  assert.match(moving.value, /Data after the picture.*: 12 bytes/);
  assert.ok(!(await bytes(moving)).includes("ftyp"));
  const text = await run(
    Buffer.concat([PNG.subarray(0, 33), chunk("tEXt", "prompt\0a secret"), chunk("caBX", "x"), PNG.subarray(33)]),
    "a.png",
  );
  assert.match(text.value, /- Text "prompt": 27 bytes\n- Other data: 13 bytes/);
  assert.deepEqual(await bytes(text), PNG);
});

test("survives damaged files", async () => {
  await assert.rejects(run("Hello", "a.txt"), /not a JPEG, PNG or WebP/);
  await assert.rejects(run(JPEG.subarray(0, 60)), /damaged/);
  await assert.rejects(run(PNG.subarray(0, 40), "a.png"), /damaged/);
  // Any wrong byte ends in a result or in an explained error, and soon.
  for (const photo of [JPEG, WEBP, PNG]) {
    for (let i = 4; i < Math.min(photo.length, 700); i++) {
      for (const value of [0, 255]) {
        const wrong = Buffer.from(photo);
        wrong[i] = value;
        try {
          assert.equal(typeof (await run(wrong)).value, "string");
        } catch (error) {
          assert.ok(error.text, `${i} ${error}`);
        }
      }
    }
  }
});

test("puts several clean photos in a ZIP, and goes on when one is wrong", async () => {
  const parts = await photoData.run(
    { files: [new File([JPEG], "a.jpg"), new File([JPEG], "a.jpg"), new File(["x"], "b.txt")] },
    "es",
  );
  assert.deepEqual([parts.length, parts[0].value, parts[0].file], [4, "2 / 3", "photos.zip"]);
  assert.match(parts[3].value, /no es JPEG/);
});
