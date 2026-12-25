# Pocketbench

Small developer tools that run entirely in your browser.

**Try it:** https://eyestechno.github.io/pocketbench/

Nothing you type leaves the page. Its security policy blocks every network request a tool could make, so it is safe for tokens and private data. No accounts, no tracking. After the first visit it also works without a connection, and the browser can install it as an app.

In English and Spanish.

## Add a tool

Each tool is one file in `tools/`: its texts, its fields and a `run` function that takes the values and the language (`en` or `es`) and returns the result. A tool with random results can set `again: true` to get a button that runs it once more. The page draws the rest. A `live` function gets the values and says whether to run again each second. A field of type `file` gives the file itself, or null. `category` is one of those in `tools/categories.js`. A result can have a `preview` function that returns an element to show above it. A `mark` function gets each line and its number, and returns `ins` or `del` to color it. `file` is optional: the name of the file when the result is downloaded, or a function that gets the values and returns it.

1. Copy `tools/json.js`, change it and add it to `tools/index.js`.
2. Add its tests in `test/`.
   Words people would search for that are not in its texts go in `tools/keywords.js`.
   If it goes with others, add it to a group in `tools/related.js`.
3. Run `npm test` with Node.js 22 or later.

To see it, run `python3 -m http.server` and open http://localhost:8000. To test it in a browser, run `npm install`, `npx playwright install chromium` and `npm run test:page`.

Released under the MIT License.
