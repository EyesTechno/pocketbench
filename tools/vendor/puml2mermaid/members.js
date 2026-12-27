// The attributes and methods of a class.

import { toMermaidText } from './text.js';

const SEPARATOR = /^(?:--|==|__|\.\.)(?:\s*(?:(?<title>\S.*?)(?<!\s)\s*)?(?:--|==|__|\.\.))?$/;
const METHOD = /^(?<start>[^(]+)\((?<parameters>.*)\)\s*:?\s*(?<result>[^)]*)$/;
const MODIFIER = /\{(?<name>static|classifier|abstract|field|method)\}\s*/gi;

/** @returns {{ separator: string } | { text: string }} */
export function readMember(line) {
  const separator = line.match(SEPARATOR);
  if (separator) return { separator: separator.groups.title ?? '' };

  const modifiers = [...line.matchAll(MODIFIER)].map((match) => match.groups.name.toLowerCase());
  const plain = line.replace(MODIFIER, '').replace(/^\\(?=[#~+-])/, '').trim();
  const visibility = plain.match(/^[+#~-](?!-)/)?.[0] ?? '';
  const content = plain.slice(visibility.length).trim();
  const method = modifiers.includes('field') ? null : content.match(METHOD);
  const text = method ? methodText(method.groups) : fieldText(content);
  return { text: `${visibility}${text}${classifier(modifiers)}` };
}

// Mermaid writes the colon before the result by itself.
function methodText({ start, parameters, result }) {
  const signature = `${memberText(start)}(${memberText(parameters)})`;
  return result ? `${signature} ${memberText(result)}` : signature;
}

// Mermaid takes what has parentheses for a method.
function fieldText(content) {
  return memberText(content).replaceAll('(', '#40;').replaceAll(')', '#41;');
}

// A line break would start another member, and a final * or $ has a meaning of its own.
function memberText(text) {
  return toMermaidText(text)
    .replaceAll('<br/>', ' ')
    .replace(/#58;(?!\/\/)/g, ':')
    .replace(/\*$/, '#42;')
    .replace(/\$$/, '#36;');
}

function classifier(modifiers) {
  if (modifiers.includes('static') || modifiers.includes('classifier')) return '$';
  return modifiers.includes('abstract') ? '*' : '';
}
