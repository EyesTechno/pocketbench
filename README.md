# Pocketbench

Small developer tools that run entirely in your browser.

**Try it:** https://eyestechno.github.io/pocketbench/

Nothing you type leaves the page. Its security policy blocks every network request a tool could make, so it is safe for tokens and private data. No accounts, no tracking. After the first visit it also works without a connection, and the browser can install it as an app. Only "Compare documents" needs one: it shows the page of [unbinary](https://github.com/EyesTechno/unbinary), which does not send your files anywhere either.

There are more than 80 tools: random values and test data, JSON, YAML, CSV and other formats, encoding, images and files, hashes, tokens and certificates, text, networks, CSS and color, dates and numbers. In English and Spanish.

It works as a bench: the tools at the side, the text and its result next to each other, and help with examples where there are any. Each tool keeps what you wrote while the page is open, and a result can go straight to another tool. On the start page, paste a text or drop a file to see what can open it.

| Keys | |
| --- | --- |
| Ctrl+K or / | Find a tool. Enter goes to the previous one |
| Ctrl+Enter | Copy the first result, or generate and copy |
| Ctrl+B | Show or hide the list |

On a Mac, Command also works in place of Ctrl.

Your browser remembers the language, the light or dark colors, the favourites, the recent tools, the size of the panels and the options of the generators. It never saves what you write.

## Use it from an MCP client

Pocketbench is also an MCP server, for programs that work with a language model. It needs Node.js 22 or later, and most clients take this configuration:

```json
{
  "mcpServers": {
    "pocketbench": {
      "command": "npx",
      "args": ["-y", "github:EyesTechno/pocketbench", "mcp"]
    }
  }
}
```

It offers seven tools instead of one for each of the page:

- `hash`, `cidr`, `timezones`, `cron` and `certificate`: what a model cannot work out reliably on its own.
- `run_tool` runs any of the others, by name.
- `find_tool` finds the one you need from a sentence and explains its inputs.

npx downloads it the first time. After that the server runs on your computer, does not connect to anything and reads no files. A tool that takes more than 5 seconds or too much memory is stopped. Your client does see what goes in and out, so do not give it real passwords, keys or tokens. The results can repeat text that you did not write, and that text can try to give orders to the client.

Some tools stay on the page: the easing curve and the SVG to CSS converter need a screen, the ones for images and files need a file, HTML to Markdown needs a browser to read the HTML, a new private key should not go through a client, and a model writes filler text on its own. To compare documents from a client, use the MCP server of [unbinary](https://github.com/EyesTechno/unbinary).

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) says where things are, how to add a tool and how to release a version.

Released under the MIT License.
