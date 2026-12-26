// What a release publishes. With the folder of an unpacked bundle in BUNDLE, it is that server that starts.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const root = join(import.meta.dirname, "..");
const folder = process.env.BUNDLE || root;
const REPO = "https://github.com/EyesTechno/pocketbench";
const read = (file, from = root) => JSON.parse(readFileSync(join(from, file), "utf8"));
const manifest = read("manifest.json", folder);

test("the files of a release agree", () => {
  const { name, version, license, engines } = read("package.json");
  const lock = read("package-lock.json");
  const server = read("server.json");
  const [bundle, ...rest] = server.packages;
  assert.deepEqual(
    [lock.version, lock.packages[""].version, manifest.version, server.version, bundle.version],
    Array(5).fill(version),
  );
  assert.deepEqual(
    [manifest.name, manifest.license, manifest.compatibility.runtimes.node],
    [name, license, engines.node],
  );
  // The registry tells capital letters apart, and takes 100 characters at most.
  assert.deepEqual(
    [server.name, server.description, server.repository.url, rest.length],
    [`io.github.EyesTechno/${name}`, manifest.description, REPO, 0],
  );
  assert.ok(server.description.length <= 100);
  assert.equal(bundle.identifier, `${REPO}/releases/download/v${version}/${name}.mcpb`);
});

test("the server starts as the manifest says", async (t) => {
  const { command, args } = manifest.server.mcp_config;
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({ command, args: args.map((arg) => arg.replace("${__dirname}", folder)) }),
  );
  t.after(() => client.close());
  assert.equal(client.getServerVersion().version, manifest.version);
  assert.deepEqual(
    (await client.listTools()).tools.map((tool) => tool.name),
    manifest.tools.map((tool) => tool.name),
  );
  const first = async (name, input) =>
    (await client.callTool({ name, arguments: input })).structuredContent.results[0].value;
  assert.equal(
    await first("hash", { text: "abc" }),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
  assert.equal(await first("run_tool", { tool: "base64", input: { text: "abc" } }), "YWJj");
});
