// The patterns of libphonenumber only have digits, sets, groups, options and counts, so all that they accept can be
// written as a list of shapes. A shape has the digits that can go in each place: 6[0-2]\d is ["6", "012", "0123456789"].
export const ANY = "0123456789";

const TOKEN = /\\d|\[[\d-]+\]|\(\?:|\(|\)|\||\?|\{\d+(?:,\d+)?\}|\d/g;

const expandSet = (set) =>
  set.slice(1, -1).replace(/(\d)-(\d)/g, (range, from, to) => ANY.slice(Number(from), Number(to) + 1));

const join = (starts, ends, longest) =>
  starts.flatMap((start) => ends.map((end) => [...start, ...end]).filter(({ length }) => length <= longest));

function countsOf(token) {
  if (token === "?") return [0, 1];
  const [least, most = least] = token.slice(1, -1).split(",").map(Number);
  return [least, most];
}

function repeat(shapes, [least, most], longest) {
  const results = [];
  let repeated = [[]];
  for (let count = 0; count <= most; count++) {
    if (count >= least) results.push(...repeated);
    repeated = join(repeated, shapes, longest);
  }
  return results;
}

// Every shape of a pattern, up to a length.
export function shapesOf(pattern, longest) {
  const tokens = pattern.match(TOKEN);
  if (tokens.join("") !== pattern) throw new Error(`Unknown syntax in ${pattern}`);
  let position = 0;

  function readOne() {
    const token = tokens[position++];
    if (token === "\\d") return [[ANY]];
    if (token.startsWith("[")) return [[expandSet(token)]];
    if (!token.startsWith("(")) return [[token]];
    const inside = readOptions();
    position++;
    return inside;
  }

  function readSequence() {
    let shapes = [[]];
    while (position < tokens.length && !"|)".includes(tokens[position])) {
      let next = readOne();
      if (/^[?{]/.test(tokens[position])) next = repeat(next, countsOf(tokens[position++]), longest);
      shapes = join(shapes, next, longest);
    }
    return shapes;
  }

  function readOptions() {
    const shapes = readSequence();
    while (tokens[position] === "|") {
      position++;
      shapes.push(...readSequence());
    }
    return shapes;
  }

  return readOptions();
}

const areWithin = (digits, others) => [...digits].every((digit) => others.includes(digit));
const areShared = (digits, others) => [...digits].some((digit) => others.includes(digit));

// How many of the numbers of a shape are in a list of shapes: "all", "none" or "some". With `isStart`, the others only
// say how a number starts.
export function overlap(shape, others, { isStart = false } = {}) {
  const comparable = others.filter(({ length }) => (isStart ? length <= shape.length : length === shape.length));
  const fits = (test) => comparable.some((other) => other.every((digits, place) => test(shape[place], digits)));
  if (fits(areWithin)) return "all";
  return fits(areShared) ? "some" : "none";
}
