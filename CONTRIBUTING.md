# Contributing

Thanks for helping. You need Node.js 22 or later. Run `npm install` once, then `npm test`.

The page needs no build. To see it, run `python3 -m http.server` and open http://localhost:8000. To test it in a browser, run `npx playwright install` and `npm run test:page`.

## Where things are

| Files | What they hold |
| --- | --- |
| `tools/` | One file per tool, and what several of them share. A big tool has more files with its name first, such as `toml-*.js`. They also run without a page |
| `tools/index.js` | The list of tools |
| `tools/vendor/` | Copies of other projects, or part of their data. Do not edit them: `npm test` compares them with their source |
| `scripts/addresses/` | Makes the towns, postcodes and address formats of each country from GeoNames, Wikidata and libaddressinput. `update.js` says how |
| `scripts/phones/` | Makes the phone numbers of each country from the data of libphonenumber. `update.js` says how |
| `scripts/puml2mermaid/` | Which commit of [puml2mermaid](https://github.com/EyesTechno/puml2mermaid) `tools/vendor/` has. `npm run puml2mermaid` copies the last one |
| `app.js`, `page/` | The page. Its texts are in `page/text.js` |
| `page/catalog.js` | What the page knows about each tool before it loads it. `npm run catalog` writes it from `tools/` |
| `sw.js` | Keeps the page for when there is no connection. It follows the imports, so there is no list of files to update |
| `mcp/` | The MCP server. `mcp/catalog.js` says which tools it offers |
| `test/` | Tests that run in Node.js |
| `e2e/` | Tests of the page in browsers |

Before you write a helper, look in `tools/texts.js`, `tools/bytes.js`, `tools/parse-json.js` and `tools/random.js`. For errors that people see, `tools/fail.js` takes the text in both languages. To read a format character by character, extend the class of `tools/text-reader.js`.

## Style

Run `npm run format` before a commit: Prettier writes the code in one way, and CI checks it.
To skip the commits that only change the format in `git blame`, run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once.

The rest is by hand. `tools/sql.js` and the `tools/sql-*.js` files are good examples:

- A function does one thing and its name says which. With more than 40 lines, it usually needs splitting.
- Functions that share variables are the methods of a class, not functions inside another one.
- No line has several statements, and no condition has another one inside its answer.
- A comment says why, not what.

## Add a tool

A tool is one file in `tools/`: its texts, its fields and a `run` function that takes the values and the language (`en` or `es`) and returns the result. The page draws the rest.

1. Copy a small one, such as `tools/json.js`, and change it. Every text goes in English and Spanish.
2. Add it to `tools/index.js` and run `npm run catalog`, so that the page can list it and find it. Run it again if you change its name, its description or its fields.
3. Add its tests in `test/<name>.test.js`. `npm test` already checks that its texts are complete and that its example works.
4. If it helps people, add it to these files:
   - `tools/keywords.js`: other words to find it by.
   - `tools/related.js`: the tools that go with it.
   - `tools/help.js`: something good to know about it, or more examples.
5. The MCP server offers it by itself. If it only makes sense on a screen, add it to `LEFT_OUT` in `mcp/catalog.js`.
6. Run `npm run format` and `npm test`.

The page loads the code of a tool when someone opens it or points at it, so nothing in `app.js` or `page/` imports a tool. `npm test` fails if `page/catalog.js` is not up to date.

A tool can also have:

- `category`: one of those in `tools/categories.js`.
- `layout: "compare"`: its first texts go side by side and the result below. The page works out any other layout from the fields.
- `file`: the name of the file when the result is downloaded, or a function that gets the values and returns it.
- `again: true`: for random results. A button makes a new one and copies its first part, also from the start page if the tool is a favourite, and the page remembers the options.
- `page`: the address of another page of this site, in each language, to show in place of the fields. It needs a connection.
- `live`: a function that gets the values and says whether to run again each second.

Fields use the types of HTML inputs, plus `textarea` and `select`. One of type `file` gives the file itself, or null, and also takes what is dropped or pasted on the page. `accept` and `multiple` work as in HTML. With `multiple` it gives a list. A field for a number that people write in their own way, such as `1.234,5`, is a `text` with `inputMode: "decimal"`, so that a phone shows its number keys.

A field of type `country` takes the codes in `countries` and, if they matter, their `callingCodes`. People find a country by its name in English or Spanish, its code or its calling code. It starts with the country of the browser, and `value` is for when that one is not in the list.

A `textarea` with `rich: true` gets HTML when someone pastes a text with its format.

A field can have `when`: a function that gets the values and says whether to show it.

A result is a text or a list of parts with `label` and `value`. A part can also have:

- `show`: a shorter text to show in place of a very long `value`. Copy and Download still take it all.
- `blob`: a file to download in place of the text. If it is a PNG image, Copy copies the image.
- `make` and `type`: in place of `blob`, a function that returns the file, or its promise, when someone asks for it, and the type that it will have.
- `dir`: `"auto"` if each line can be in Arabic, Hebrew or another language that goes from right to left.
- `preview`: a function that returns an element to show above the text. It gets a function to change the text, for previews where people choose something.
- `mark`: a function that gets each line and its number, and returns `ins` or `del` to color it.

## Release a version

1. Put the version in `package.json`, `package-lock.json`, `manifest.json` and `server.json`, also in its address. `npm test` fails if one is different.
2. Write what is new in `.github/release-notes/v<version>.md`. Without that file, the release lists the pull requests.
3. When it is merged and the tests pass, push the tag `v<version>` on that commit. The `Release` workflow tries the bundle of the MCP server on each system, creates the release and publishes it to the [MCP Registry](https://registry.modelcontextprotocol.io).

A published version cannot be changed or published again. To fix something, release another one.
