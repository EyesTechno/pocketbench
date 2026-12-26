// Pieces of patterns that several kinds of diagrams use. Each one can match a text in only one way:
// otherwise a long line that fits almost everything would take minutes.

/** The inside of `<<service>>`. */
export const STEREOTYPE_TEXT = '(?:(?!>>).)*';
export const STEREOTYPE = `<<${STEREOTYPE_TEXT}>>`;

/** A web address after a name, as in `[[https://example.com]]`. */
export const ADDRESS = String.raw`(?:\s*(?<address>\[\[.*?\]\]))?`;
export const NO_ADDRESS = 'the web address is not kept';

/** Colours after a name, as in `#LightBlue`, `#red|blue`, `##red` or `#line:red;back:white`. */
export const COLOURS = String.raw`(?:\s*##?[\w;:.\[\]\\/|-]+)*`;
