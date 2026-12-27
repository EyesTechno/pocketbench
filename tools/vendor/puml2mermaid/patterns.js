// Pieces of patterns that several kinds of diagrams use.
//
// Every pattern of this program, here and in the other files, can match a text in only one way. Otherwise a long line
// that almost fits takes minutes. For example, `\s*(.*?)\s*;` tries each end of the text with each of the spaces after
// it, so there it is `\s*(.*\S)\s*;` or a text without spaces at its end. test/time.test.js looks for such patterns.

/** The inside of `<<service>>`. */
export const STEREOTYPE_TEXT = '(?:(?!>>).)*';
export const STEREOTYPE = `<<${STEREOTYPE_TEXT}>>`;

/** A web address after a name, as in `[[https://example.com]]`. It ends at the last bracket of the first `]]`. */
export const ADDRESS = String.raw`(?:\s*(?<address>\[\[(?:(?!\]\](?!\])).)*\]\]))?`;
export const NO_ADDRESS = 'the web address is not kept';

/** The parts of an address in a text, `[[https://example.com{hint} the shop]]`. Another `[[` starts another address. */
export const ADDRESS_URL = String.raw`(?:[^\s\[\]{]|\[(?!\[))+(?=[\s\]{])`;
export const ADDRESS_HINT = String.raw`(?:\{[^{}]*\})?`;
export const ADDRESS_WORDS = String.raw`(?:[^\[\]]|\[(?!\[))*`;

const COLOUR = String.raw`\s*##?(?:[\w;:.\\/|-]|\[[\w;:.\\/|-]*\])+`;
/** Colours after a name, as in `#LightBlue`, `#red|blue`, `##red` or `#line:red;line.[bold]`. */
export const COLOURS = String.raw`(?:${COLOUR})*(?!\s*#)`;

const COLOUR_RUN = new RegExp(`(?<!\\s)(?:${COLOUR})+`, 'g');

/** Divides `Shop #red`, where the name can have any symbol, into the name and the colours at its end. */
export function splitColours(text) {
  const last = [...text.matchAll(COLOUR_RUN)].at(-1);
  const isAtEnd = last && last.index + last[0].length === text.length;
  const end = isAtEnd ? last.index : text.length;
  return { name: text.slice(0, end), colours: text.slice(end) };
}

const LETTER = String.raw`[\p{L}\p{N}_]`;
/** After the letters and dots of a name. In `a..b` and `a.b.c` the last dot can be a line, but not one before it. */
export const NO_MORE_DOTS = String.raw`(?!\.\.|\.[\p{L}\p{N}_$@\\/?:]+\.)`;
/** The end of a name, as in `web-shop`. In `a-b-c` the last hyphen can be a line, but not one before it. */
export const HYPHENS = hyphensWithout('');

/** The same, where `part` is a pattern of what cannot be after a hyphen of a name. */
export function hyphensWithout(part) {
  const hyphen = part && `(?!${part})`;
  return `(?:-${hyphen}${LETTER}+)*(?!-${hyphen}${LETTER}+-${LETTER})`;
}
