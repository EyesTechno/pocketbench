// The macros of the C4-PlantUML library, written again with only what Mermaid can draw. The preprocessor reads them
// in the place of the library, so a C4 diagram becomes a component diagram, or a sequence diagram.

const LIBRARY_FILE = /(?:^|[/<])C4(?:_(?<kind>Context|Container|Component|Deployment|Dynamic|Sequence))?(?:\.\w+)?>?$/i;
const DEFINITION = String.raw`^[^\S\n]*!(?:define(?:long)?|(?:unquoted\s+)?procedure)\s+`;
const DEFINES_C4 = new RegExp(String.raw`${DEFINITION}(?:Person|System|Container|Component|Rel)\w*\(`, 'm');

// Colours, icons and legends. The readers say that styling is lost when they find this line.
const STYLING = 'skinparam C4';

const LAST = '$sprite="", $tags="", $link=""';
const THINGS = [
  { name: 'Person', parameters: `$descr="", ${LAST}, $type=""` },
  { name: 'System', parameters: `$descr="", ${LAST}, $type="", $baseShape=""` },
  { name: 'Container', parameters: `$techn="", $descr="", ${LAST}, $baseShape=""` },
  { name: 'Component', parameters: `$techn="", $descr="", ${LAST}, $baseShape=""` },
];
const SHAPES = [['', 'rectangle'], ['Db', 'database'], ['Queue', 'queue']];
const BOUNDARIES = { Enterprise_Boundary: 'enterprise', System_Boundary: 'system', Container_Boundary: 'container' };
const NODES = ['Deployment_Node', 'Deployment_Node_L', 'Deployment_Node_R', 'Node', 'Node_L', 'Node_R'];

const DIRECTIONS = {
  '': '--', _U: '-up-', _Up: '-up-', _D: '-down-', _Down: '-down-', _L: '-left-', _Left: '-left-', _R: '-right-',
  _Right: '-right-', _Neighbor: '-', _Back: '--', _Back_Neighbor: '-',
};
const LAYOUTS = ['U', 'Up', 'D', 'Down', 'L', 'Left', 'R', 'Right', 'Distance'];
const STYLES = [
  'AddElementTag', 'AddRelTag', 'AddBoundaryTag', 'AddPersonTag', 'AddExternalPersonTag', 'AddSystemTag',
  'AddExternalSystemTag', 'AddContainerTag', 'AddExternalContainerTag', 'AddComponentTag', 'AddExternalComponentTag',
  'AddNodeTag', 'UpdateElementStyle', 'UpdateRelStyle', 'UpdateBoundaryStyle', 'UpdateEnterpriseBoundaryStyle',
  'UpdateSystemBoundaryStyle', 'UpdateContainerBoundaryStyle', 'UpdateLegendTitle', 'UpdateSkinparamsAndLegendEntry',
  'SetDefaultLegendEntries', 'HIDE_STEREOTYPE', 'HIDE_PERSON_SPRITE', 'SHOW_PERSON_SPRITE', 'SHOW_PERSON_PORTRAIT',
  'SHOW_PERSON_OUTLINE', 'SHOW_LEGEND', 'SHOW_FLOATING_LEGEND', 'SHOW_DYNAMIC_LEGEND', 'SHOW_ELEMENT_TYPE',
  'SHOW_FOOT_BOXES', 'LAYOUT_WITH_LEGEND', 'LAYOUT_AS_SKETCH',
];
const STYLE_PARAMETERS = [
  'name', 'tagStereo', 'elementName', 'bgColor', 'fontColor', 'borderColor', 'shadowing', 'shape', 'sprite', 'techn',
  'legendText', 'legendSprite', 'borderStyle', 'borderThickness', 'textColor', 'lineColor', 'lineStyle',
  'lineThickness', 'type', 'alias', 'details', 'hideStereotype', 'hidePersonType', 'newTitle', 'tagStereoEntries',
].map((name) => `$${name}=""`).join(', ');

const procedure = (name, parameters, ...body) => {
  return [`!unquoted procedure ${name}(${parameters})`, ...body, '!endprocedure'];
};

const TEXT = [
  // `Web shop`, `[Node.js]` and what it does, as the library writes them.
  '!function $c4Text($label, $techn, $descr)',
  '!if ($techn != "")', '!$label = $label + "\\n[" + $techn + "]"', '!endif',
  '!if ($descr != "")', '!$label = $label + "\\n\\n" + $descr', '!endif',
  '!return $label',
  '!endfunction',
  '!function $c4Tags($kind, $tags)',
  '!if ($tags != "")', '!return "<<" + $tags + ">> <<" + $kind + ">>"', '!endif',
  '!return "<<" + $kind + ">>"',
  '!endfunction',
];
const ICONS = [
  '!if ($sprite + $tags != "")', STYLING, '!endif',
  // An icon with spaces is a description in the wrong place, and the library shows it too.
  '!if (%strpos($sprite, " ") > 0) && (%strpos($sprite, "=") < 0)', '!$descr = $descr + "\\n" + $sprite', '!endif',
];

function things(write) {
  return THINGS.flatMap(({ name, parameters }) => {
    const shapes = name === 'Person' ? SHAPES.slice(0, 1) : SHAPES;
    return shapes.flatMap(([suffix, shape]) => ['', '_Ext'].flatMap((end) => {
      const kind = `${end ? 'external_' : ''}${name.toLowerCase()}`;
      const techn = parameters.includes('$techn') ? '$techn' : '$type';
      const line = write({ kind, shape, techn });
      return procedure(`${name}${suffix}${end}`, `$alias, $label, ${parameters}`, ...ICONS, line);
    }));
  });
}

function relations(write) {
  const parameters = `$from, $to, $label, $techn="", $descr="", ${LAST}`;
  return Object.entries(DIRECTIONS).flatMap(([suffix, line]) => {
    const arrow = suffix.startsWith('_Back') ? `<${line}` : `${line}>`;
    const single = write({ name: `Rel${suffix}`, parameters, arrow });
    if (suffix.startsWith('_Back')) return single;
    return [...single, ...write({ name: `BiRel${suffix}`, parameters, arrow: `<${arrow}` })];
  });
}

const LAYOUT = [
  ...['LAYOUT_LEFT_RIGHT', 'LAYOUT_LANDSCAPE'].flatMap((name) => procedure(name, '', 'left to right direction')),
  ...procedure('LAYOUT_TOP_DOWN', '', 'top to bottom direction'),
  // Mermaid decides where things go.
  ...LAYOUTS.flatMap((side) => procedure(`Lay_${side}`, '$from, $to, $distance=""')),
  ...STYLES.flatMap((name) => procedure(name, STYLE_PARAMETERS, STYLING)),
];

const boundaries = (line) => [
  ...procedure('Boundary', '$alias, $label, $type="", $tags="", $link="", $descr=""', line),
  ...Object.entries(BOUNDARIES).flatMap(([name, type]) => {
    return procedure(name, '$alias, $label, $tags="", $link="", $descr=""', `!$type = "${type}"`, line);
  }),
];

const INDEX = [
  '!global $c4Index = 1',
  '!global $c4Last = 0',
  '!function SetIndex($new, $offset=1)',
  '!global $c4Last = %intval($new)', '!global $c4Index = $c4Last + %intval($offset)', '!return $c4Last',
  '!endfunction',
  '!function Index($offset=1) return SetIndex($c4Index, $offset)',
  '!function LastIndex() return $c4Last',
  '!procedure increment($offset=1)', '!$c4Index = $c4Index + %intval($offset)', '!endprocedure',
  '!procedure setIndex($new)', '!$c4Index = %intval($new)', '!endprocedure',
];

const COMPONENTS = [
  ...TEXT,
  ...things(({ kind, shape, techn }) => {
    return `${shape} "$c4Text($label, ${techn}, $descr)" $c4Tags("${kind}", $tags) as $alias`;
  }),
  ...boundaries('rectangle "$c4Text($label, $type, $descr)" as $alias'),
  ...NODES.flatMap((name) => procedure(name, `$alias, $label, $type="", $descr="", ${LAST}`, ...ICONS,
    'node "$c4Text($label, $type, $descr)" $c4Tags("node", $tags) as $alias')),
  ...LAYOUT,
  ...INDEX,
];

const RELATIONS = [
  ...relations(({ name, parameters, arrow }) => procedure(name, parameters, ...ICONS,
    `$from ${arrow} $to : $c4Text($label, $techn, $descr)`)),
  ...procedure('Rel_', '$from, $to, $label, $arrow', '$from $arrow $to : $label'),
  ...procedure('Rel_', '$from, $to, $label, $techn, $arrow', '$from $arrow $to : $c4Text($label, $techn, "")'),
];

const NUMBERED_RELATIONS = [
  ...relations(({ name, parameters, arrow }) => [
    ...procedure(name, `${parameters}, $index=""`, '!if ($index == "")', '!$index = Index()', '!endif', ...ICONS,
      `$from ${arrow} $to : $index: $c4Text($label, $techn, $descr)`),
    ...procedure(name.replace('Rel', 'RelIndex'), `$index, ${parameters}`, ...ICONS,
      `$from ${arrow} $to : $index: $c4Text($label, $techn, $descr)`),
  ]),
];

const SEQUENCE = [
  ...TEXT,
  ...things(({ kind, techn }) => `participant "$c4Text($label, ${techn}, "")" as $alias $c4Tags("${kind}", $tags)`),
  // Mermaid writes the title of a box in one line.
  '!function $c4Title($label, $type)', '!if ($type != "")', '!return $label + " [" + $type + "]"', '!endif',
  '!return $label', '!endfunction',
  ...boundaries('box "$c4Title($label, $type)"'),
  ...procedure('Boundary_End', '', 'end box'),
  ...LAYOUT,
  ...INDEX,
  ...['SHOW_INDEX', 'SHOW_ELEMENT_DESCRIPTIONS'].flatMap((name) => procedure(name, '$show=""', STYLING)),
  ...procedure('Rel', `$from, $to, $label, $techn="", $descr="", ${LAST}, $index="", $rel="->"`, ...ICONS,
    '$from $rel $to : $c4Text($label, $techn, $descr)'),
];

/** @returns the kind of C4 diagram that this path of the library is for, or undefined if it is another file */
export function c4KindOf(path) {
  const file = path.replaceAll('\\', '/').match(LIBRARY_FILE);
  return file ? (file.groups.kind ?? 'Context').toLowerCase() : undefined;
}

/** A copy of the library in the repository is the same library. Another file can have that name too. */
export function isC4Library(text) {
  return DEFINES_C4.test(text);
}

/** The lines that say what the macros mean. */
export function c4Library(kind) {
  if (kind === 'sequence') return SEQUENCE;
  return [...COMPONENTS, ...(kind === 'dynamic' ? NUMBERED_RELATIONS : RELATIONS)];
}
