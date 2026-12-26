// The functions that PlantUML has for its preprocessor. Each one receives the values between its parentheses.
// The others, such as the date or the contents of a file, are reported.

import { isTrue } from './expression.js';

const text = (value) => String(value ?? '');

export const BUILTINS = new Map(Object.entries({
  true: () => 1,
  false: () => 0,
  not: (value) => Number(!isTrue(value)),
  boolval: (value) => Number(isTrue(value) && text(value).toLowerCase() !== 'false'),
  string: text,
  intval: (value) => Number.parseInt(value, 10) || 0,
  strlen: (value) => text(value).length,
  strpos: (value, searched) => text(value).indexOf(text(searched)),
  substr: (value, start, length) => text(value).slice(start, length === undefined ? undefined : start + length),
  upper: (value) => text(value).toUpperCase(),
  lower: (value) => text(value).toLowerCase(),
  newline: () => '\\n',
  breakline: () => '\\n',
}));

/** The ones that read or change what the diagram defines. */
export const NAME_BUILTINS = new Map(Object.entries({
  variable_exists: (names, name) => Number(names.variable(withDollar(name)) !== undefined || names.macros.has(name)),
  function_exists: (names, name) => Number(names.macros.has(name)),
  get_variable_value: (names, name) => names.variable(withDollar(name)) ?? '',
  set_variable_value: (names, name, value) => {
    names.setVariable(withDollar(name), value);
    return '';
  },
}));

function withDollar(name) {
  return text(name).startsWith('$') ? name : `$${name}`;
}
