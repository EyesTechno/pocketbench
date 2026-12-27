// The attributes and methods of a class.

import { toUnderscoredText } from './text.js';

const SEPARATOR = /^(?:--|==|__|\.\.)(?:\s*(?:(?<title>\S.*?)(?<!\s)\s*)?(?:--|==|__|\.\.))?$/;
const METHOD = /^(?<start>[^(]+)\((?<parameters>.*)\)\s*(?<colon>:?)\s*(?<ending>[^)]*)$/;
const MODIFIER = /\{(?<name>static|classifier|abstract|field|method)\}\s*/gi;

/** @returns {{ text: string, problem?: string }} The text is empty if there is nothing to write. */
export function readMember(line) {
  const separator = line.match(SEPARATOR);
  if (separator) return { text: '', problem: separator.groups.title && 'Mermaid has no headings between members' };

  const modifiers = [...line.matchAll(MODIFIER)].map((match) => match.groups.name.toLowerCase());
  const plain = line.replace(MODIFIER, '').replace(/^\\(?=[#~+-])/, '').trim();
  if (!plain) return { text: '' };
  const visibility = plain.match(/^[+#~-](?!-)/)?.[0] ?? '';
  const content = plain.slice(visibility.length).trim();
  const method = modifiers.includes('field') ? null : content.match(METHOD)?.groups;
  const text = method ? methodText(method) : fieldText(content);
  return { text: `${visibility}${text}${classifier(modifiers)}`, problem: method && endingProblem(method) };
}

// Mermaid writes the colon before the result by itself, and also before the `const` and the `= 0` of C++.
function methodText({ start, parameters, ending }) {
  const signature = `${memberText(start)}(${memberText(parameters)})`;
  if (!ending || ending === ';') return signature;
  // At the start of a text = is the mark of a heading, and after ~ it is a sign.
  return `${signature} ${memberText(ending.replace(/^=/, '~='))}`;
}

function endingProblem({ colon, ending }) {
  if (ending === ';') return 'the semicolon is left out, because Mermaid would write a colon before it';
  return ending && !colon ? 'Mermaid writes a colon before what follows the brackets' : undefined;
}

// Mermaid takes what has parentheses for a method.
function fieldText(content) {
  return memberText(content).replaceAll('(', '#40;').replaceAll(')', '#41;');
}

// A line break would start another member, and a final * or $ has a meaning of its own.
function memberText(text) {
  return toUnderscoredText(text)
    .replaceAll('<br/>', ' ')
    .replace(/#58;(?!\/\/)/g, ':')
    .replace(/\*$/, '#42;')
    .replace(/\$$/, '#36;');
}

function classifier(modifiers) {
  if (modifiers.includes('static') || modifiers.includes('classifier')) return '$';
  return modifiers.includes('abstract') ? '*' : '';
}
