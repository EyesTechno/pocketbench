# Pocketbench

Small developer tools that run entirely in your browser.

**Try it:** https://eyestechno.github.io/pocketbench/

Nothing you type leaves the page. Its security policy blocks every network request a tool could make, so it is safe for tokens and private data. No accounts, no tracking. After the first visit it also works without a connection, and the browser can install it as an app.

There are more than 70 tools: JSON, YAML, CSV and other formats, encoding, hashes, tokens and certificates, text, networks, CSS and color, dates and numbers. In English and Spanish.

## Add a tool

Each tool is one file in `tools/`: its texts, its fields and a `run` function that takes the values and the language (`en` or `es`) and returns the result. The page draws the rest.

1. Copy `tools/json.js`, change it and add it to `tools/index.js`.
2. Add its tests in `test/`.
3. If people would search for it with other words, add them to `tools/keywords.js`. If it goes with other tools, add it to a group in `tools/related.js`.
4. Run `npm test` with Node.js 22 or later.

To see it, run `python3 -m http.server` and open http://localhost:8000. To test it in a browser, run `npm install`, `npx playwright install chromium` and `npm run test:page`.

A tool can also have:

- `category`: one of those in `tools/categories.js`.
- `file`: the name of the file when the result is downloaded, or a function that gets the values and returns it.
- `again: true`: a button to run it once more, for random results.
- `live`: a function that gets the values and says whether to run again each second.

Fields use the types of HTML inputs, plus `textarea` and `select`. One of type `file` gives the file itself, or null.

A result is a text or a list of parts with `label` and `value`. A part can also have:

- `preview`: a function that returns an element to show above the text.
- `mark`: a function that gets each line and its number, and returns `ins` or `del` to color it.

Released under the MIT License.
