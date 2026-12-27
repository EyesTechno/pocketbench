import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import * as all from "../tools/index.js";
import { LEFT_OUT, find, tools } from "../mcp/catalog.js";
import { fit, write } from "../mcp/server.js";
import { ENDLESS, startingValues } from "./helpers.js";

const CLI = fileURLToPath(new URL("../mcp/cli.js", import.meta.url));

const connect = async (options) => {
  const client = new Client({ name: "test", version: "1.0.0" }, options);
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [CLI, "mcp"], stderr: "pipe" }));
  return client;
};

let client;

before(async () => {
  client = await connect();
});

after(() => client.close());

const call = (name, args, options) => client.callTool({ name, arguments: args }, options);
const run = (tool, input, more) => call("run_tool", { tool, input, ...more });

const text = (result) => {
  assert.ok(!result.isError, result.content[0].text);
  return result.content[0].text;
};

const error = (result) => {
  assert.equal(result.isError, true, result.content[0].text);
  return result.content[0].text;
};

const value = (result, label) => {
  text(result);
  return result.structuredContent.results.find((part) => part.label === label)?.value;
};

test("lists few tools, with strict inputs and true annotations", async () => {
  const { tools: list } = await client.listTools();
  assert.deepEqual(
    list.map((tool) => tool.name),
    ["hash", "cidr", "timezones", "cron", "certificate", "find_tool", "run_tool"],
  );
  for (const tool of list) {
    assert.ok(tool.description && tool.title, tool.name);
    assert.equal(tool.inputSchema.additionalProperties, false, tool.name);
    assert.deepEqual(tool.annotations, { readOnlyHint: true, openWorldHint: false });
  }
  // It all goes into the context of each client: about 2,500 tokens.
  assert.ok(JSON.stringify(list).length < 10000);
});

test("speaks the current protocol and the older ones", async () => {
  assert.equal(client.getDiscoverResult(), undefined);
  const modern = await connect({ versionNegotiation: { mode: "auto" } });
  try {
    assert.ok(modern.getDiscoverResult());
    assert.match(
      (await modern.callTool({ name: "cidr", arguments: { text: "10.0.0.0/8" } })).content[0].text,
      /16777216/,
    );
  } finally {
    await modern.close();
  }
});

test("the tools called by name give exact answers", async () => {
  assert.equal(
    value(await call("hash", { text: "abc" }), "SHA-256"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
  // Here each byte counts, so line breaks stay as they come.
  assert.notEqual(
    value(await call("hash", { text: "a\r\nb" }), "SHA-256"),
    value(await call("hash", { text: "a\nb" }), "SHA-256"),
  );
  const network = await call("cidr", { text: "10.20.0.0/22", inside: "10.20.4.1" });
  assert.equal(value(network, "Usable addresses (1022)"), "10.20.0.1 - 10.20.3.254");
  assert.match(value(network, "Is it inside?"), /^No/);
  // Between the clock changes of the United States and Europe.
  assert.match(
    value(
      await call("timezones", { when: "2027-03-16T15:00", from: "America/New_York", to: "Europe/Madrid" }),
      "Converted",
    ),
    /20:00 \(UTC\+01:00\)/,
  );
  assert.match(
    value(await call("timezones", { when: "2027-03-16T15:00", from: "UTC", to: "Asia/Kolkata" }), "Converted"),
    /20:30/,
  );
  assert.match(value(await call("cron", { text: "30 9 29 2 *" }), "Next runs"), /^\d{4}-02-29 09:30\n/);
  assert.match(
    value(await call("certificate", { text: all.certificate.fields[0].example }), "Validity (UTC)"),
    /2076-12-12/,
  );
});

for (const [id, tool] of Object.entries(tools)) {
  test(`run_tool gives the same as the page: ${id}`, async () => {
    const input = Object.fromEntries(
      tool.fields
        .filter((field) => "example" in field || field.value !== undefined)
        .map((field) => [field.id, field.example ?? field.value]),
    );
    const { results } = (await run(id, input, { max_chars: 200000 })).structuredContent;
    const expected = await tool.run(startingValues(tool.fields), "en");
    const parts = typeof expected === "string" ? [{ label: { en: "Result" }, value: expected }] : expected;
    assert.deepEqual(
      results.map((result) => result.label),
      parts.map((part) => part.label.en),
    );
    // Random or tied to the moment.
    if (!tool.again && !["bcrypt", "totp", "certificate", "cron"].includes(id)) {
      assert.deepEqual(
        results.map((result) => result.value),
        parts.map((part) => part.value),
      );
    }
  });
}

test("find_tool understands a sentence, in English or Spanish", async () => {
  const cases = {
    hmac: "verify the signature of a GitHub webhook",
    jwt: "check whether a JWT signature is valid",
    semver: "does version 1.4.2 satisfy ^1.2.0",
    dates: "how many weekdays between two dates",
    checksum: "md5 hashes of this text",
    idDate: "creation date of a discord snowflake id",
    specificity: "which css selector wins",
    unicode: "find invisible characters in a string",
    yaml: "convertir yaml a json",
    spanishId: "generate a fake spanish DNI",
    spanishIdCheck: "is this NIF valid",
    emails: "random emails for testing",
    testCards: "a test credit card number",
  };
  for (const [id, need] of Object.entries(cases)) assert.equal(find(need, 3)[0], id, need);
  assert.match(
    text(await call("find_tool", { need: "compare two JSON documents" })),
    /^jsonDiff: [^]*\n- before \(string, required\)/,
  );
  assert.match(text(await call("find_tool", { need: "cors", limit: 1 })), /^cors: [^]*"GET" "HEAD"/);
  assert.equal(text(await call("find_tool", { need: "json documents", limit: 2 })).split("\n\n").length, 2);
  assert.match(text(await call("find_tool", { need: "weather in Dublin" })), /^No tool does that\. There are: \w+, /);
});

test("a wrong input says how to put it right", async () => {
  assert.match(
    error(await run("jsonDiff", { before: "{}" })),
    /^Missing: after\.\n\njsonDiff: [^]*- after \(string, required\)/,
  );
  assert.match(error(await run("json", { text: { a: 1 } })), /whole document inside one string/);
  assert.match(error(await run("json", { text: "{}", colour: 1 })), /no input called "colour"/);
  assert.match(error(await run("json", { text: "{}", indent: "3" })), /must be one of: "0" "2" "4"/);
  assert.match(
    error(await run("semver", { text: "^0.2.3" })),
    /\nInputs: semver\(text, range\?\)\. find_tool explains them\.$/,
  );
  assert.match(error(await run("uuid", { count: 5000 })), /from 1 to 1000/);
  // 175928847299117063 is not a number that JavaScript can hold.
  assert.match(error(await run("idDate", { text: 175928847299117063 })), /in quotes/);
  assert.match(error(await run("dates", { from: "2026-02-30", to: "2026-03-01" })), /real date/);
  assert.match(error(await run("ratio", { newWidth: 100 })), /^Missing: width, height/);
  assert.match(
    error(await call("timezones", { when: "2026-07-01T09:00", from: "madrid", to: "UTC" })),
    /Did you mean Europe\/Madrid\?/,
  );
  assert.match(error(await call("timezones", { when: "2026-07-01T09:00Z", from: "UTC", to: "UTC" })), /without Z/);
  assert.match(error(await call("cidr", { text: "10.0.0.0/8", extra: 1 })), /cidr/);
  assert.match(error(await run("fileHash", { file: "/etc/passwd" })), /run_tool/);
  assert.match(error(await run("constructor", {})), /run_tool/);
  await assert.rejects(call("nothing", {}));
  assert.equal(value(await run("timestamp", { text: 1700000000 }), "Seconds"), "1700000000");
  assert.equal(value(await run("uuid", { version: 7, count: "2" }), "Result").split("\n").length, 2);
});

test("text gets the line breaks that the page would give it", async () => {
  assert.equal((await run("lines", { text: "b\r\na\r\nb" })).structuredContent.results[0].value, "a\nb");
});

test("stops what takes too long, and goes on", async () => {
  const answered = [];
  const slow = run("regex", { pattern: "(a+)+$", text: `${"a".repeat(50)}b` }).finally(() => answered.push("slow"));
  assert.equal(
    value(await run("regex", { pattern: "a", text: "banana", mode: "replace", replacement: "o" }), "Replaced text"),
    "bonono",
  );
  assert.deepEqual(answered, [], "others are answered meanwhile");
  assert.match(error(await slow), /^Stopped after 5 seconds[^]*repetitions/);
  assert.match(error(await run("json", { text: "a".repeat(1100000) })), /too long/);
  // Many at once wait for their turn.
  const many = await Promise.all(Array.from({ length: 12 }, (_, i) => run("cidr", { text: `10.0.${i}.0/24` })));
  many.forEach((result, i) => assert.equal(value(result, "Network"), `10.0.${i}.0/24`));
});

test("stops what takes too much memory", async () => {
  const result = error(
    await run("regex", { pattern: "a", text: "a".repeat(100000), mode: "replace", replacement: "$'$`$'$`$'$`$'$`" }),
  );
  assert.match(result, /memory|string length/i);
  text(await run("cidr", { text: "10.0.0.0/8" }));
});

test("a cancelled call stops working", async () => {
  const stop = new AbortController();
  const calls = Array.from({ length: 4 }, () => run("regex", { pattern: "(a+)+$", text: `${"a".repeat(50)}b` }, {}));
  const cancelled = call(
    "run_tool",
    { tool: "regex", input: { pattern: "(a+)+$", text: `${"a".repeat(50)}b` } },
    { signal: stop.signal },
  );
  setTimeout(() => stop.abort(), 200);
  await assert.rejects(cancelled);
  for (const result of await Promise.all(calls)) error(result);
  text(await run("cidr", { text: "10.0.0.0/8" }));
});

test("cuts long results and gives more when asked", async () => {
  const long = "x".repeat(20000);
  const short = await run("cases", { text: long });
  const more = await run("cases", { text: long }, { max_chars: 200000 });
  assert.ok(text(short).length < 11000);
  assert.match(text(short), /cut: \d+ of 20000 characters/);
  assert.equal(short.structuredContent.results[0].cut, 20000);
  assert.ok(more.structuredContent.results[0].value.length === 20000 && !("cut" in more.structuredContent.results[0]));
  assert.deepEqual(
    fit(
      [
        { label: "a", value: "x".repeat(50), length: 50 },
        { label: "b", value: "short", length: 5 },
      ],
      20,
    ),
    [
      { label: "a", value: "x".repeat(15), cut: 50 },
      { label: "b", value: "short" },
    ],
  );
  assert.equal(fit([{ label: "a", value: "ab🎉", length: 4 }], 3)[0].value, "ab");
});

test("a value cannot pass for another one", () => {
  assert.equal(write({ label: "Text", value: "a\n```\nCode: 1" }), "Text:\n````\na\n```\nCode: 1\n````");
  assert.equal(write({ label: "Text", value: "a" }), "Text: a");
});

test("no tool can use the network, files or programs", () => {
  const folder = new URL("../tools/", import.meta.url);
  for (const name of readdirSync(folder, { recursive: true }).filter((file) => file.endsWith(".js"))) {
    const code = readFileSync(new URL(name.replaceAll("\\", "/"), folder), "utf8");
    for (const [, from] of code.matchAll(/^(?:import|export)\b[^;"'=]*["']([^"']+)["'];/gm)) {
      assert.match(from, /^\.\/(vendor\/[\w-]+\/)?[\w-]+\.js$/, `${name} imports ${from}`);
    }
    // Large code loads when its tool runs. It is always one of the files here, with its name written in full.
    assert.doesNotMatch(
      code.replace(/\bimport\("\.\/(vendor\/[\w-]+\/)?[\w-]+\.js"\)/g, ""),
      /\bimport\s*\(|\bprocess\.|\brequire\s*\(|sendBeacon/,
      name,
    );
  }
  assert.match(readFileSync(new URL("../mcp/worker.js", import.meta.url), "utf8"), /delete globalThis/);
  assert.deepEqual(
    Object.keys(all).filter((id) => !(id in tools)),
    Object.keys(LEFT_OUT),
  );
});

const start = (args) => {
  const child = spawn(process.execPath, [CLI, ...args]);
  const out = { stdout: "", stderr: "" };
  for (const name of ["stdout", "stderr"]) {
    child[name].setEncoding("utf8").on("data", (piece) => {
      out[name] += piece;
    });
  }
  return { child, done: new Promise((resolve) => child.on("close", (code) => resolve({ code, ...out }))) };
};

test("closes with its input, even in the middle of something slow", async () => {
  const { child, done } = start(["mcp"]);
  const send = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  send({
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } },
  });
  send({ method: "notifications/initialized" });
  // Four at once and five seconds each: to wait for all of them would take 50 seconds.
  for (let id = 2; id < 42; id++) {
    send({
      id,
      method: "tools/call",
      params: {
        name: "run_tool",
        arguments: { tool: "regex", input: { pattern: "(a+)+$", text: `${"a".repeat(50)}b` } },
      },
    });
  }
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const from = Date.now();
  child.stdin.end();
  const { code, stdout } = await done;
  assert.equal(code, 0);
  assert.ok(Date.now() - from < ENDLESS, "it does not wait for the slow ones");
  for (const line of stdout.trim().split("\n")) assert.equal(JSON.parse(line).jsonrpc, "2.0");
});

test("without the right command it explains itself", async () => {
  for (const args of [[], ["other"], ["mcp", "more"]]) {
    const { code, stdout, stderr } = await start(args).done;
    assert.equal(code, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /pocketbench mcp/);
  }
  assert.match((await start(["--help"]).done).stdout, /pocketbench mcp/);
});

test("takes a country by its code, says which ones there are and warns about real numbers", async () => {
  const input = { country: "ES", kind: "landline", format: "spaced", count: 3 };
  const spanish = await run("phones", input);
  assert.match(text(spanish), /could be someone's, do not call them or send them messages/);
  assert.match(spanish.structuredContent.results[0].value, /^(\+34 [89]\d\d \d\d \d\d \d\d\n?){3}$/);
  assert.match(text(await run("phones", {})), /nobody has them[^+]*\+1\d{3}55501\d\d/);
  assert.match(text(await run("phones", { country: "gb" })), /\+447700900\d{3}/);
  assert.match(error(await run("phones", { country: "XX" })), /"country" must be one of: "AC" "AD" .*"ZW"\./);
  assert.match(text(await call("find_tool", { need: "phones" })), /country \(string, optional, one of "AC" "AD"/);
});
