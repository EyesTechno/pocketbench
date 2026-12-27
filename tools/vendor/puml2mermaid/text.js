// Turns PlantUML text, which can carry its own markup, into text that is safe anywhere in Mermaid.

import { ADDRESS_HINT, ADDRESS_URL, ADDRESS_WORDS } from './patterns.js';

/** A space, for the places where Mermaid needs a text. Without it, it would show the id or fail. */
export const NO_TEXT = '#32;';

const LINE_BREAK = '\u0000';

// Markup that only changes how a text looks. Types such as Map<S, B>, Set<Color> and Box<S extends Shop> are not.
const STYLE_TAG = new RegExp([
  String.raw`</?(?:b|i|u|s|w|sub|sup|plain|code)(?::[^<>]*)?>`, // <b>, </b> and <u:red>
  String.raw`<(?:color|back)[\s:]+[^\s<>]+>|<size[\s:]+\d+>|<(?:font|img)[\s:][^<>]*>`, // <color:red> and <size:12>
  '</(?:color|back|size|font|img)>',
  '<[&$][^<>]*>', // <&icon> and <$sprite>
].join('|'), 'gi');
// Alone in its line it opens or closes a block of code.
const CODE_LINE = /(^|\u0000)\s*<\/?code>\s*(?=\u0000|$)/gi;
// <math>a^2</math> and <latex>\alpha</latex>
const FORMULA = /<(math|latex)>(.*?)<\/\1>/gi;
// At the end of a line it opens nothing, so it is text, as in: List<S>
const LAST_TAG = /<(?:[biusw]|back|sub|sup|plain|code)>(?=\s*(?:\u0000|$))/gi;
// <<include>> is written «include» in any text
const GUILLEMETS = /<<([^<>\u0000]+)>>/g;
const LINK = new RegExp(String.raw`\[\[(?<url>${ADDRESS_URL})${ADDRESS_HINT}(?<label>${ADDRESS_WORDS})\]\]`, 'g');
// **bold**, //italic//, __underlined__, --struck--, ""monospaced"" and ~~waved~~
const FIRST_MARK = /(?:\*\*|(?<!:)\/\/|__|""|~~)(?=\S)/g;

// == Heading
const HEADING = /^=+\s*(?=[\p{L}\p{N}])/u;
// ~** is not the start of bold text, but two stars.
const ESCAPED_MARKS = /~(\*\*|\/\/|__|""|--|~~|[<#=|*[-])/g;
// &#9989; and <U+2713>
const NUMBERED = /&#(\d{1,7});|<U\+([\dA-F]{1,6})>/gi;
const SPACE = 0x20;
const FIRST_LETTER_NOT_ASCII = 0x80;
const LAST_CHARACTER = 0x10FFFF;
const PRIVATE_RANGE = 0xE000;

// Mermaid would take these for its own syntax, or for Markdown.
const SPECIAL = new RegExp([
  String.raw`[#;"<>{}:%\x60\\@]`,
  String.raw`(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])`, // _word_, but not order_id
  String.raw`^[-+]|^\*(?=\s)`, // the start of a list
  String.raw`[.)](?<=^\d+.)(?=\s|$)`, // 1. and 1)
  String.raw`&(?=\w)`, // &amp;
  String.raw`\$(?=\$)|(?<=\$)\$`, // $$formula$$
  String.raw`(?<=www)\.`, // www.example.org, which is a link in Markdown
].join('|'), 'gu');
const NAMED_ENTITIES = { '"': '#quot;', '<': '#lt;', '>': '#gt;' };

const READABLE = {
  '#38;': '&', '#58;': ':', '#64;': '@', '#95;': '_', '#123;': '{', '#125;': '}', '#quot;': '"',
};
// Mermaid 11 undoes the codes of a label with several lines before it looks for Markdown. A space without width
// (65279) next to the mark avoids it, and in the place of ` there is another accent that looks the same (715).
const MARKDOWN = /#(?:42|95|126|64|96);|(?<=www)#46;|#58;(?=\/\/)|#36;(?=#36;)|&(?=\s)/g;
const LIST_OR_HEADING = /^(?=#(?:35|43|45|gt);|\d+#(?:41|46);)/;
const HARMLESS = {
  '#42;': '#42;#65279;', '#95;': '#95;#65279;', '#126;': '#126;#65279;', '#64;': '#65279;#64;', '#96;': '#715;',
  '#46;': '#65279;#46;', '#58;': '#58;#65279;', '#36;': '#36;#65279;', '&': '#38;',
};
const WITHOUT_WIDTH = '\uFEFF';
// The & of a=1&b=2 and the $ of $$x$$: Mermaid 11 writes a part of their codes.
const WRONG_IN_MIND_MAP = /#38;(?=\w)|#36;/;
const PAIRS = ['*', '~']; // *word* and ~word~, but not 0..*

export function escapeText(text) {
  const escaped = text.replace(SPECIAL, toEntity);
  return PAIRS.reduce((line, mark) => (line.split(mark).length > 2 ? line.replaceAll(mark, toEntity) : line), escaped);
}

function toEntity(character) {
  return NAMED_ENTITIES[character] ?? `#${character.codePointAt(0)};`;
}

/** Text without markup, escaped for Mermaid, with <br/> for the line breaks. */
export function toMermaidText(text) {
  const label = plainLines(text).map(escapeText).join('<br/>').replace(/^(<br\/>)+|(?<!<br\/>)(<br\/>)+$/g, '');
  return label.includes('<br/>') ? avoidMarkdown(label) : label;
}

/**
 * The same for the names and members of classes and for the text on a line. There PlantUML does not underline what is
 * between `__`, so `__init__` keeps them.
 */
export function toUnderscoredText(text) {
  return toMermaidText(text.replace(/(?<!~)__/g, '~__'));
}

function avoidMarkdown(label) {
  return label.replace(MARKDOWN, (mark) => HARMLESS[mark]).replace(LIST_OR_HEADING, '#65279;');
}

/**
 * The text of a box in a mind map, or null if it cannot be there. Mermaid 11 looks for Markdown there also if it has
 * only one line, and takes a line of = for a heading. The space without width is not a code, because it would be
 * next to another.
 */
export function toMindMapText(text) {
  const safe = avoidMarkdown(toMermaidText(text)).replaceAll('#65279;', WITHOUT_WIDTH);
  const label = safe.replaceAll('<br/>=', `<br/>${WITHOUT_WIDTH}=`) || NO_TEXT;
  return WRONG_IN_MIND_MAP.test(label) ? null : label;
}

/** Joins texts for Mermaid, each one in its own lines. */
export function stackTexts(...texts) {
  const written = texts.filter(Boolean);
  if (written.length < 2) return written.join('');
  return written.map((text) => (text.includes('<br/>') ? text : avoidMarkdown(text))).join('<br/>');
}

/** The texts of `<<Entity>> <<Root>>`. */
export function stereotypeTexts(written) {
  return [...written.matchAll(/<<(.*?)>>/g)].map((match) => toMermaidText(withoutSpot(match[1]))).filter(Boolean);
}

/** The text of a stereotype. `(S,#FF7700) Singleton` also says the letter and the colour of a circle. */
export function withoutSpot(stereotype) {
  return stereotype.replace(/^\s*\([^)]*\)/, '').trim();
}

/**
 * Text without markup on one line and not escaped, for a title: Mermaid reads it apart from the diagram.
 * There it takes `<b` for HTML and `&amp;` for a code, so these characters are written in their wide form.
 */
export function toPlainText(text) {
  return plainLines(text).join(' ').trim().replaceAll('<', '＜').replaceAll('>', '＞').replace(/&(?=\w+;)/g, '＆');
}

function plainLines(text) {
  const unmarked = hideEscaped(text.replace(FORMULA, formulaCode))
    .replace(/\\t/g, ' ')
    .replace(/\\[nlr]|%newline\(\)|%n\(\)|<br\s*\/?>/g, LINE_BREAK)
    .replace(LINK, (_, url, label) => label.trim() || url)
    .replace(GUILLEMETS, (_, words) => `«${words.trim()}»`)
    .replace(CODE_LINE, '')
    .replace(LAST_TAG, (tag) => tag.replace(/./g, hideCharacter))
    .replace(STYLE_TAG, '');
  return withoutPairedMarks(unmarked)
    .split(LINE_BREAK)
    .map((line) => showEscaped(line.trim().replace(HEADING, '')));
}

/** `**bold**` as `bold`. A mark without a second one is text, and then those after it do not have one either. */
function withoutPairedMarks(text) {
  const marksWithoutEnd = new Set();
  const firstMark = new RegExp(FIRST_MARK);
  let written = '';
  let position = 0;
  for (let match = firstMark.exec(text); match; match = firstMark.exec(text)) {
    const [mark] = match;
    const start = match.index + mark.length;
    const end = marksWithoutEnd.has(mark) ? -1 : findSecondMark(text, mark, start + 1);
    if (end === -1) {
      marksWithoutEnd.add(mark);
      firstMark.lastIndex = match.index + 1;
    } else {
      written += text.slice(position, match.index) + text.slice(start, end);
      position = end + mark.length;
      firstMark.lastIndex = position;
    }
  }
  return written + text.slice(position);
}

function findSecondMark(text, mark, from) {
  let end = text.indexOf(mark, from);
  while (end !== -1 && /\s/.test(text[end - 1])) end = text.indexOf(mark, end + 1);
  return end;
}

/** In a formula, \neq is not a line break and `eq`. */
function formulaCode(written, kind, code) {
  return code.trim().replaceAll('\\', hideCharacter);
}

/** Moves the characters after a ~, or written with their number, to a private range where they are not markup. */
function hideEscaped(text) {
  return text
    .replace(ESCAPED_MARKS, (_, marks) => marks.replace(/./gu, hideCharacter))
    .replace(NUMBERED, (written, decimal, hexadecimal) => {
      const code = decimal ? Number(decimal) : Number.parseInt(hexadecimal, 16);
      if (code < SPACE || code > LAST_CHARACTER) return written;
      return code < FIRST_LETTER_NOT_ASCII ? hideCharacter(String.fromCharCode(code)) : String.fromCodePoint(code);
    })
    .replace(/\\\\/g, hideCharacter('\\'));
}

const hideCharacter = (character) => String.fromCodePoint(character.codePointAt(0) + PRIVATE_RANGE);

function showEscaped(text) {
  return text.replace(/[\uE000-\uE07F]/g, (hidden) => String.fromCodePoint(hidden.codePointAt(0) - PRIVATE_RANGE));
}

/**
 * The text of a block in a sequence diagram. Mermaid 11 cuts long words there, even in the middle of a code, so
 * what is not special in that place stays as it is.
 */
export function toBlockText(text) {
  return toMermaidText(text).replace(/#(?:38;(?!\w+#59;)|(?:58|64|95|123|125|quot);)/g, (code) => READABLE[code]);
}

/** The lines of a block, such as a long note, as one text. */
export function joinLines(lines) {
  return toMermaidText(asOneText(lines));
}

/** The lines of a block with the mark that PlantUML uses for a line break between them. */
export function asOneText(lines) {
  return lines.map((line) => line.text).join('\\n');
}

export function unquote(text) {
  return text.replace(/^"(.*)"$/, '$1');
}

/** The same for a text that can have quotes inside too: `"buys" and "sells"` keeps its quotes. */
export function unquoteWhole(text) {
  return text.replace(/^"([^"]*)"$/, '$1');
}
