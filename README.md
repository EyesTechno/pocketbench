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

Your browser remembers the language, the favourites, the recent tools, the size of the panels and the options of the generators. It never saves what you write.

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

Some tools stay on the page: the easing curve and the SVG to CSS converter need a screen, the ones for images and files need a file, and a model writes filler text on its own. To compare documents from a client, use the MCP server of [unbinary](https://github.com/EyesTechno/unbinary).

## Add a tool

Each tool is one file in `tools/`: its texts, its fields and a `run` function that takes the values and the language (`en` or `es`) and returns the result. The page draws the rest.

1. Copy `tools/json.js`, change it and add it to `tools/index.js`.
2. Add its tests in `test/`.
3. If people would search for it with other words, add them to `tools/keywords.js`. If it goes with other tools, add it to a group in `tools/related.js`. If there is something good to know about it, or more examples, add them to `tools/help.js`.
4. Run `npm install` once and `npm test`, with Node.js 22 or later. The MCP server offers the new tool by itself. If it only makes sense on a screen, add it to `LEFT_OUT` in `mcp/catalog.js`.

To see it, run `python3 -m http.server` and open http://localhost:8000. To test it in a browser, run `npx playwright install` and `npm run test:page`.

A tool can also have:

- `category`: one of those in `tools/categories.js`.
- `layout: "compare"`: its first texts go side by side and the result below. The page works out any other layout from the fields.
- `file`: the name of the file when the result is downloaded, or a function that gets the values and returns it.
- `again: true`: for random results. A button makes a new one and copies its first part, also from the start page if the tool is a favourite, and the page remembers the options.
- `page`: the address of another page of this site, in each language, to show in place of the fields. It needs a connection.
- `live`: a function that gets the values and says whether to run again each second.

Fields use the types of HTML inputs, plus `textarea` and `select`. One of type `file` gives the file itself, or null, and also takes what is dropped or pasted on the page. `accept` and `multiple` work as in HTML. With `multiple` it gives a list.

A field can have `when`: a function that gets the values and says whether to show it.

A result is a text or a list of parts with `label` and `value`. A part can also have:

- `show`: a shorter text to show in place of a very long `value`. Copy and Download still take it all.
- `blob`: a file to download in place of the text. If it is a PNG image, Copy copies the image.
- `preview`: a function that returns an element to show above the text. It gets a function to change the text, for previews where people choose something.
- `mark`: a function that gets each line and its number, and returns `ins` or `del` to color it.

## Release a version

1. Put the version in `package.json`, `package-lock.json`, `manifest.json` and `server.json`, also in its address. `npm test` fails if one is different.
2. Write what is new in `.github/release-notes/v<version>.md`. Without that file, the release lists the pull requests.
3. When it is merged and the tests pass, push the tag `v<version>` on that commit. The `Release` workflow tries the bundle of the MCP server on each system, creates the release and publishes it to the [MCP Registry](https://registry.modelcontextprotocol.io).

A published version cannot be changed or published again. To fix something, release another one.

Released under the MIT License.
