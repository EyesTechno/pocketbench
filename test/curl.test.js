import test from "node:test";
import assert from "node:assert/strict";
import { curl } from "../tools/index.js";

// Runs the generated code and returns what it asks for.
async function sent(text) {
  let seen;
  const code = curl.run({ text });
  await new Function("fetch", "console", `return (async () => {${code}\n})()`)(
    async (url, o = {}) => {
      seen = { url, ...o };
      return { status: 200, headers: [], text: async () => "" };
    },
    { log() {} },
  );
  return seen;
}

test("converts simple requests", async () => {
  assert.deepEqual(await sent("curl https://a.b/c"), { url: "https://a.b/c" });
  assert.deepEqual(await sent("$ curl -sSL a.b"), { url: "http://a.b" });
  assert.equal((await sent("curl -I https://a.b")).method, "HEAD");
  assert.equal((await sent("curl -XDELETE 'https://a.b/1?x=1&y=2'")).url, "https://a.b/1?x=1&y=2");
});

test("sends data as curl does", async () => {
  const form = { "Content-Type": "application/x-www-form-urlencoded" };
  assert.deepEqual(await sent("curl https://a.b -d x=1 -d y=2"), {
    url: "https://a.b",
    method: "POST",
    headers: form,
    body: "x=1&y=2",
  });
  assert.equal(
    (await sent("curl -G a.b/?q=1#top -d x=1 --data-urlencode 'n=a b&c'")).url,
    "http://a.b/?q=1&x=1&n=a%20b%26c#top",
  );
  assert.equal(
    (await sent("curl a.b --data-urlencode user@x=1 --data-urlencode a=b@c=d --data-urlencode =e")).body,
    "user@x=1&a=b%40c%3Dd&e",
  );
  for (const text of ["@x", "a@x"]) {
    assert.throws(() => curl.run({ text: `curl a.b --data-urlencode ${text}` }), /cannot read a file/);
  }
  assert.equal((await sent("curl a.b --data-raw @x")).body, "@x");
  const json = await sent(`curl a.b --json '{"a": [1, "b c"]}'`);
  assert.equal(json.body, '{"a":[1,"b c"]}');
  assert.deepEqual(json.headers, { "Content-Type": "application/json", Accept: "application/json" });
  assert.equal((await sent(`curl a.b --json '{"a":1' --json ',"b":2}'`)).body, '{"a":1,"b":2}');
  assert.equal((await sent("curl a.b -d '' -d a -d b --json c -d d")).body, "a&bc&d");
  // Rewriting this number would change it.
  assert.equal((await sent(`curl a.b --json '{"id": 12345678901234567890}'`)).body, '{"id": 12345678901234567890}');
  // In an object of JavaScript, this name would not be a key.
  assert.equal((await sent(`curl a.b --json '{"__proto__": {"a": 1}}'`)).body, '{"__proto__": {"a": 1}}');
  assert.deepEqual(
    [...(await sent("curl a.b -F a=1 -F 'b=x y'")).body],
    [
      ["a", "1"],
      ["b", "x y"],
    ],
  );
});

test("reads headers and passwords", async () => {
  assert.equal(
    (await sent("curl a.b -u ada:pässword")).headers.Authorization,
    `Basic ${Buffer.from("ada:pässword").toString("base64")}`,
  );
  assert.deepEqual((await sent("curl a.b -H 'X: 1' -H 'Accept:' -H 'Y;' -A me")).headers, {
    X: "1",
    Y: "",
    "User-Agent": "me",
  });
  assert.deepEqual((await sent("curl a.b -H 'X: 1' -H 'x: 2'")).headers, [
    ["X", "1"],
    ["x", "2"],
  ]);
  assert.match(curl.run({ text: "curl a.b -b a=1" }), /^\/\/ Browsers ignore/);
});

test("sends the letters of a header in the bytes that curl sends", async () => {
  const value = "Señor 😀";
  const { headers } = await sent(`curl a.b -H 'X-Name: ${value}'`);
  const bytes = Uint8Array.from(new Headers(headers).get("x-name"), (letter) => letter.charCodeAt(0));
  assert.equal(new TextDecoder().decode(bytes), value);
});

test("reads the type and the file name of a form field", async () => {
  const form = async (field) => {
    const value = (await sent(`curl a.b -F '${field}'`)).body.get("m");
    return typeof value === "string" ? value : [await value.text(), value.type, value.name];
  };
  assert.deepEqual(await form('m={"a":1};type=application/json'), ['{"a":1}', "application/json", "blob"]);
  assert.deepEqual(await form("m=v;filename=f.csv;type=text/csv;charset=utf-8"), [
    "v",
    "text/csv;charset=utf-8",
    "f.csv",
  ]);
  assert.deepEqual(await form("m=v;filename=F.JPG"), ["v", "image/jpeg", "F.JPG"]);
  assert.deepEqual(await form("m=v;filename=txt"), ["v", "", "txt"]);
  const noteOf = (field) => /^\/\/ .*line break.*$/m.exec(curl.run({ text: `curl a.b -F '${field}'` }))?.[0];
  assert.equal(noteOf("m=a\nb"), "// fetch changes each line break of the field m to \\r\\n, and curl does not.");
  assert.equal(noteOf("m=a\r\nb"), undefined);
  assert.equal(noteOf("m=a\nb;type=text/plain"), undefined);
  assert.equal(await form('m="a;b\\"c"'), 'a;b"c');
  assert.equal(await form("m= a b "), "a b");
  assert.equal(await form('m=" a "'), " a ");
  assert.equal(await form("m=v;x=y"), "v");
  assert.equal(await form("m="), "");
  assert.equal((await sent("curl a.b --form-string 'm=v;type=a/b'")).body.get("m"), "v;type=a/b");
  assert.throws(() => curl.run({ text: "curl a.b -F 'm=v;headers=\"X: 1\"'" }), /cannot add headers/);
});

test("sends a form that the server can read when -H gives its type", async () => {
  for (const type of ["multipart/form-data", "Multipart/Form-Data; boundary=x"]) {
    const { method, headers, body } = await sent(`curl a.b -H 'content-type: ${type}' -H 'X-A: 1' -F name=Ada`);
    const request = new Request("http://a.b", { method, headers, body });
    assert.equal((await request.formData()).get("name"), "Ada");
    assert.equal(request.headers.get("x-a"), "1");
  }
  // The server needs the text that separates the fields, and fetch only adds it to its own type.
  const mixed = "curl a.b -H 'Content-Type: multipart/mixed' -F name=Ada";
  assert.throws(() => curl.run({ text: mixed }), /only send a form as multipart\/form-data/);
});

test("says which values the shell would put", async () => {
  const noteOf = (text) => /^\/\/ The shell puts .*$/m.exec(curl.run({ text }))?.[0];
  assert.equal(
    noteOf('curl "https://$HOST/x" -H "Authorization: Bearer ${TOKEN}" -d "{\\"at\\": \\"$(date +%s)\\"}" -o $FILE'),
    "// The shell puts a value in place of $HOST, ${TOKEN}, $(date +%s). Here you have to write it.",
  );
  assert.match(noteOf(`curl a.b --json '{"key": "'"$(tr '\\\\n' _ < key)"'"}'`), /in place of \$\(tr/);
  assert.equal(noteOf("curl a.b -d '$HOST ${TOKEN} `date`' -H \"X: \\$HOST\""), undefined);
  assert.equal((await sent("curl $API/x")).url, "$API/x");
  assert.equal((await sent('curl "https://${HOST}/x"')).url, "https://${HOST}/x");
  assert.throws(() => curl.run({ text: 'curl "https://${HOST}/{a,b}"' }), /add -g/);
  // In these, the name of the variable would not be in the code.
  for (const text of ['-u "ada:$PASSWORD"', '"https://$PASSWORD@a.b"', '-G --data-urlencode "q=$PASSWORD"']) {
    assert.throws(() => curl.run({ text: `curl a.b ${text}`.replace('a.b "https', '"https') }), /value of \$PASSWORD/);
  }
});

test("reads a command with quotes inside other quotes", async () => {
  // Bash ends each of these commands at its own parenthesis.
  for (const command of [
    '$(cat "a b")',
    "$(echo ')\"')",
    '$(cat "$(ls "a b")")',
    "$(echo $((1 + (2 * 3))))",
    "$(a \\))",
  ]) {
    const { url, body } = await sent(`curl -d "x=${command}&y" a.b/${command}`);
    assert.equal(body, `x=${command}&y`);
    assert.ok(decodeURI(url).endsWith(command), url);
  }
  assert.throws(() => curl.run({ text: 'curl a.b -d "$(date"' }), /never closes/);
  assert.throws(() => curl.run({ text: `curl a.b -d "${"$(".repeat(100_000)}"` }), /never closes/);
});

test("keeps the notes in their comment", async () => {
  assert.equal((await sent("curl a.b -F $'x\\nthrow 1;//=v;type=a/b'")).method, "POST");
  assert.equal((await sent('curl a.b -d "$(date\nthrow 1)"')).method, "POST");
});

test("sends each line of a JSON for lines as it is", async () => {
  for (const type of ["application/x-ndjson", "application/jsonl", "application/json-seq"]) {
    assert.equal((await sent(`curl a.b -H 'Content-Type: ${type}' -d '{"a": 1}\n'`)).body, '{"a": 1}\n');
  }
});

test("says that browsers ignore the headers that they write", () => {
  const isIgnored = (name) => /^\/\/ Browsers ignore/.test(curl.run({ text: `curl a.b -H '${name}: 1'` }));
  for (const name of ["Sec-Fetch-Mode", "sec-ch-ua", "DNT", "Origin", "Proxy-X"]) assert.ok(isIgnored(name), name);
  for (const name of ["Accept", "X-Date", "Secret"]) assert.ok(!isIgnored(name), name);
});

test("moves a password in the address to a header", async () => {
  const { url, headers } = await sent("curl 'https://us%40er:p%3Aw@a.b/c@d?e=f@g'");
  assert.equal(url, "https://a.b/c@d?e=f@g");
  assert.equal(headers.Authorization, `Basic ${btoa("us@er:p:w")}`);
  assert.equal((await sent("curl ada@a.b")).headers.Authorization, `Basic ${btoa("ada:")}`);
  assert.equal((await sent("curl a.b/@x")).headers, undefined);
});

test("repeats options as curl does", async () => {
  assert.deepEqual((await sent("curl a.b -b a=1 -b 'b=2; c=3' -A one -A two -e http://x -e http://y")).headers, {
    Cookie: "a=1;b=2; c=3",
    "User-Agent": "two",
    Referer: "http://y",
  });
  assert.equal((await sent("curl a.b -e 'http://x;auto'")).headers.Referer, "http://x");
  assert.equal((await sent("curl a.b -u a:b -u c:d")).headers.Authorization, `Basic ${btoa("c:d")}`);
  assert.equal((await sent("curl a.b --oauth2-bearer t -u a:b")).headers.Authorization, "Bearer t");
});

test("removes the headers that -H leaves empty", async () => {
  const { headers, body } = await sent("curl a.b -d x=ñ -H 'Content-Type:'");
  assert.equal(headers, undefined);
  assert.equal(new Request("http://a.b", { method: "POST", body }).headers.get("content-type"), null);
  assert.equal(new TextDecoder().decode(body), "x=ñ");
  assert.equal(
    (await sent("curl a.b -u a:b -A x -e y -b c=1 -H authorization: -H User-Agent: -H Referer: -H Cookie:")).headers,
    undefined,
  );
  assert.equal((await sent("curl a.b -A '' -e ''")).headers, undefined);
  assert.deepEqual((await sent("curl a.b --json '{}' -H Accept: -H content-type: -H 'Content-Type: a/b'")).headers, {
    "Content-Type": "a/b",
  });
});

test("does not send a pattern of addresses as one address", async () => {
  for (const url of ["a.b/{x,y}", "a.b/[1-3]", "a.b/?q={x}", "a.b/?a[0]=1", "http://a.b/[::1]"]) {
    assert.throws(() => curl.run({ text: `curl '${url}'` }), /add -g/, url);
  }
  for (const [text, url] of [
    ["-g 'a.b/{x,y}?a[0]=1'", "http://a.b/{x,y}?a[0]=1"],
    ["'a.b/?a[]=1&b=\\{x\\}'", "http://a.b/?a[]=1&b={x}"],
    ["'http://[::1]:80/x'", "http://[::1]:80/x"],
    ["'http://[fe80::1%25en0]/'", "http://[fe80::1%25en0]/"],
    ["-G a.b -d 'q={1,2}'", "http://a.b?q={1,2}"],
  ]) {
    assert.equal((await sent(`curl ${text}`)).url, url);
  }
});

test("splits the command as a shell does", async () => {
  assert.equal((await sent(`curl a.b \\\n  -d "it's \\"\\$5\\" \\n"`)).body, `it's "$5" \\n`);
  assert.equal((await sent("curl a.b -d $'it\\'s\\n\\u00f1'")).body, "it's\nñ");
  assert.equal(
    (await sent("curl a.b -d $'\\xc3\\xb1\\303\\261 \\U0001F389 \\ud83c\\udf89 \\101\\e\\a\\q\\\\'")).body,
    "ññ 🎉 🎉 A\x1b\x07\\q\\",
  );
  assert.equal((await sent("curl a.b -d $'\\cA\\cz\\c[\\c?'")).body, "\x01\x1a\x1b\x7f");
  assert.equal((await sent("curl a.b -d $'one\\0two'three")).body, "onethree");
  assert.equal((await sent("curl a.b -d 'a'\"b\"c\\ d")).body, "abc d");
  // Text cannot leave its string in the code.
  assert.equal((await sent(`curl a.b -d '");alert(1)//\`\${x}\n'`)).body, '");alert(1)//`${x}\n');
});

test("reads --url-query as curl does", async () => {
  for (const [text, url] of [
    ["a.b --url-query 'q=a b&c' --url-query n=2", "http://a.b?q=a%20b%26c&n=2"],
    ["'a.b/?x=1#top' --url-query +q=a%20b", "http://a.b/?x=1&q=a%20b#top"],
    ["'a.b/?' --url-query '=v w'", "http://a.b/?v%20w"],
    ["-G 'a.b/?x=1&' -d q=2", "http://a.b/?x=1&q=2"],
  ]) {
    assert.equal((await sent(`curl ${text}`)).url, url);
  }
  assert.equal((await sent("curl a.b --url-query q=1 -d x=2")).body, "x=2");
  assert.throws(() => curl.run({ text: "curl -G a.b --url-query q=1 -d x=2" }), /not both/);
});

test("reads a range as curl does", async () => {
  assert.deepEqual((await sent("curl -r 0-99 a.b")).headers, { Range: "bytes=0-99" });
  assert.deepEqual((await sent("curl --range 5 a.b")).headers, { Range: "bytes=5-" });
});

test("ignores the options that do not change what curl sends", async () => {
  const options = "-#qJD - --retry 3 --retry-delay 2 --retry-max-time 9 --retry-all-errors --retry-connrefused";
  const text = `curl a.b ${options} --trace a --trace-ascii b --trace-time`;
  assert.deepEqual(await sent(text), { url: "http://a.b" });
});

test("explains what it cannot convert", () => {
  const bad = {
    "wget a.b": /start with curl/,
    curl: /address is missing/,
    "curl a.b c.d": /more than one/,
    'curl ^"https://a.b/^"': /Windows cmd/,
    'curl "https://a.b/" ^\n  -H "Accept: */*" ^\n  --compressed': /Windows cmd/,
    "curl 'a.b": /never closes/,
    "curl a.b -d @file": /cannot read a file/,
    "curl a.b --nope": /does not know/,
    "curl a.b -H": /needs a value/,
    "curl a.b | jq": /outside quotes/,
    "curl a.b -x p": /no equivalent/,
    "curl a.b -X GET -d a": /cannot send data/,
    "curl a.b -H nope": /not a header/,
    "curl a.b -r 0-9 -d a": /only without data/,
    "curl a.b -F 'a=(b)'": /opens a group/,
    "curl ftp://a.b/c": /not ftp/,
    "curl -O sftp://a.b/c": /not sftp/,
  };
  for (const [text, error] of Object.entries(bad)) assert.throws(() => curl.run({ text }), error, text);
});
