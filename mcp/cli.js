#!/usr/bin/env node
const USAGE =
  "Usage: pocketbench mcp\n\nStarts an MCP server with the tools of Pocketbench, over standard input and output.\n";

const [command, ...rest] = process.argv.slice(2);

if (command === "mcp" && !rest.length) {
  await (await import("./server.js")).start();
} else if (command === "--help" || command === "-h") {
  process.stdout.write(USAGE);
} else {
  process.stderr.write(USAGE);
  process.exitCode = 1;
}
