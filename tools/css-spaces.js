// Writes the pieces of a selector, an at-rule or a value. Many spaces in CSS mean something, as in "a :hover" or
// "1px + 2px", so one is only added or removed in the places that are known to be the same without it.
import { split } from "./css-split.js";
import { opens } from "./css-tree.js";

const SELECTOR = "selector";
const AT_RULE = "at-rule";
const VALUE = "value";
export { AT_RULE, SELECTOR, VALUE };

const COMBINATORS = [">", "+", "~"];
// Between parentheses in these there are declarations: (min-width: 600px).
const WITH_DECLARATIONS = /^@(media|supports|container)$/i;
const DOUBLED_COLOR = /^#(?:([\da-f])\1)(?:([\da-f])\2)(?:([\da-f])\3)(?:([\da-f])\4)?$/i; // #ffcc00 or #ffcc0080

const isMark = (token, ...marks) => token?.kind === "mark" && marks.includes(token.value);

// Whether two tokens next to each other are still the same two.
function canTouch(previous, next) {
  try {
    const [first, second] = split(previous.value + next.value);
    return first.value === previous.value && second?.value === next.value;
  } catch {
    return false;
  }
}

// Whether the token at a place is the : of a declaration in an at-rule.
function endsProperty(tokens, at) {
  const [open, name, colon] = tokens.slice(Math.max(0, at - 2), at + 1);
  return !!colon && open.value === "(" && name.kind === "name" && isMark(colon, ":");
}

// The space that goes before a token. `had` is what there was: nothing, a space or a line break.
function spaceBefore(tokens, at, had, { context, isSmall, depth }) {
  const previous = tokens[at - 1];
  const next = tokens[at];
  const nice = isSmall ? "" : " ";
  if (opens(previous) || next.kind === "close") return had === "\n" ? had : "";
  if (isMark(next, ",")) return "";
  if (isMark(previous, ",")) return had === "\n" ? had : nice;
  if (context === AT_RULE && WITH_DECLARATIONS.test(tokens[0].value)) {
    if (endsProperty(tokens, at)) return "";
    if (endsProperty(tokens, at - 1)) return nice;
  }
  if (previous.kind === "at") return had || nice;
  if (context === SELECTOR && !depth && isMark(previous, ...COMBINATORS) !== isMark(next, ...COMBINATORS)) return nice;
  if (context === VALUE && isMark(previous, "!")) return "";
  if (context === VALUE && isMark(next, "!")) return nice;
  if (context === VALUE && isSmall && (isMark(previous, "/") || isMark(next, "/"))) return "";
  return had;
}

// The same number or color with fewer characters.
function shorten({ kind, value }) {
  if (kind === "number") return value.replace(/^([+-]?)0+(?=\.\d)/, "$1");
  if (kind === "hash") return value.replace(DOUBLED_COLOR, "#$1$2$3$4");
  return value;
}

// Joins the spaces and, in small CSS, the comments with the token that they go before.
function withSpaces(tokens, { context, isSmall }) {
  const solid = [];
  let had = "";
  for (const token of tokens) {
    if (token.kind === "space") {
      const isBreak = context === VALUE && !isSmall && token.value.includes("\n");
      had = isBreak || had === "\n" ? "\n" : " ";
    } else if (token.kind !== "comment" || !isSmall) {
      solid.push({ token, had });
      had = "";
    }
  }
  return solid;
}

// `pad` gives the start of a line that is some levels inside the declaration.
export function write(tokens, { context, isSmall, keepsColors, pad }) {
  const solid = withSpaces(tokens, { context, isSmall });
  const only = solid.map(({ token }) => token);
  let text = "";
  let depth = 0;
  solid.forEach(({ token, had }, at) => {
    if (token.kind === "close") depth--;
    if (at) {
      const space = spaceBefore(only, at, had, { context, isSmall, depth });
      if (space === "\n") text += `\n${pad(depth + 1)}`;
      else if (space || canTouch(only[at - 1], token)) text += space;
      // Without its space or its comment, "/ *" would start a comment and "a/**/b" would be one word.
      else text += had || "/**/";
    }
    const canShorten = isSmall && context === VALUE && !(keepsColors && token.kind === "hash");
    text += canShorten ? shorten(token) : token.value;
    if (opens(token)) depth++;
  });
  return text;
}
