// Turns the colours of PlantUML into the styles of Mermaid.

import { STYLING } from './reader.js';

// The names that browsers know, which PlantUML knows too.
const NAMES = new Map(`
aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4
black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0
chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff
darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9
darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000
darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f
darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969
dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc
ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 grey 808080 green 008000 greenyellow adff2f
honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa
lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff
lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1
lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899
lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000
mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371
mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970
mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000
olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98
paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd
powderblue b0e0e6 purple 800080 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072
sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd
slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080
thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5
yellow ffff00 yellowgreen 9acd32
`.trim().split(/\s+/).flatMap((word, index, words) => (index % 2 === 0 ? [[word, words[index + 1]]] : [])));

const PARTS = { back: 'fill', background: 'fill', line: 'stroke', border: 'stroke', text: 'color' };
const LIGHT_ENOUGH = 140;

/** `LightBlue`, `#abc` or `red|blue`, of which only the first is kept, as `#rrggbb`. */
function toHex(written) {
  const name = written.replace(/^#/, '').split(/[|\\/-]/)[0].toLowerCase();
  if (/^[\da-f]{6}$/.test(name)) return `#${name}`;
  if (/^[\da-f]{3}$/.test(name)) return `#${[...name].map((digit) => digit + digit).join('')}`;
  return NAMES.has(name) ? `#${NAMES.get(name)}` : undefined;
}

function toNumbers(hex) {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
}

/** Black or white, the one that is easier to read on this colour. The theme of the page can be light or dark. */
function textOn(hex) {
  const [red, green, blue] = toNumbers(hex);
  return red * 0.299 + green * 0.587 + blue * 0.114 > LIGHT_ENOUGH ? '#000000' : '#ffffff';
}

/**
 * The style of a box from what is written after its name: `#LightBlue`, `##red` or `#back:white;line:red;text:blue`.
 * What Mermaid cannot keep, such as the second colour of `#red|blue`, is reported.
 */
export function boxStyle(written, line, reader) {
  const style = {};
  let isWhole = true;
  for (const { name, colour } of (written ?? '').split(/(?=(?<!#)#)/).flatMap(splitParts)) {
    const property = PARTS[name.toLowerCase()];
    const hex = toHex(colour);
    if (property && hex) style[property] = hex;
    if (!property || !hex || /[|\\/-]/.test(colour)) isWhole = false;
  }
  if (!isWhole) reader.lose(line, STYLING);
  if (style.fill) style.color ??= textOn(style.fill);
  return toStyle(style);
}

/** `#back:white;line:red` as its parts. A colour alone is the one of the box, and with two # that of its border. */
function splitParts(written) {
  const text = written.trim();
  if (!text) return [];
  if (text.startsWith('##')) return [{ name: 'line', colour: text.slice(2) }];
  return text.slice(1).split(';').filter(Boolean).map((part) => {
    const { name = 'back', colour } = part.match(/^(?:(?<name>\w+)[:.])?(?<colour>.*)$/).groups;
    return { name, colour };
  });
}

/** The style of a line whose colour is in brackets, as in `-[#red,bold]->`, or at the end, as in `#line:red`. */
export function lineStyle(body, after, line, reader) {
  const [colour, ...rest] = splitParts(body.match(/#[^\],;]+/)?.[0] ?? after ?? '');
  if (!colour) return '';
  const hex = ['back', 'line'].includes(colour.name) && toHex(colour.colour);
  if (!hex || rest.length > 0) reader.lose(line, STYLING);
  return hex ? toStyle({ stroke: hex }) : '';
}

function toStyle(style) {
  return Object.entries(style).map(([name, value]) => `${name}:${value}`).join(',');
}

/** For what is behind other things. It lets the page through, so the text can be read with any theme. */
export function backgroundOf(written = '') {
  const hex = toHex(written.trim());
  return hex && `rgba(${toNumbers(hex).join(', ')}, 0.3)`;
}
