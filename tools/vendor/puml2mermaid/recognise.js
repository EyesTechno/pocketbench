// Tells if a text is PlantUML. Many other texts have lines that PlantUML would draw, such as `name: Ada`.

const MERMAID_KINDS = [
  'sequenceDiagram', '(?:class|state)Diagram(?:-v2)?', 'erDiagram', 'requirementDiagram', 'gantt', 'journey', 'kanban',
  'mindmap', 'timeline', 'quadrantChart', 'zenuml', 'C4(?:Context|Container|Component|Dynamic|Deployment)',
  '(?:sankey|xychart|block|packet|radar|treemap|architecture)(?:-beta)?', String.raw`xychart(?:-beta)?\s+horizontal`,
  String.raw`gitGraph(?:\s+(?:LR|TB|BT))?:?`, String.raw`(?:graph|flowchart)(?:-elk)?(?:\s+(?:TB|TD|BT|RL|LR))?`,
  String.raw`pie(?:\s+(?:showData|title\s.*))?`,
].join('|');
const MERMAID_START = new RegExp(`^(?:${MERMAID_KINDS});?$`);
const BEFORE_MERMAID = /^(?:%%.*|`{3,}\s*mermaid|~{3,}\s*mermaid|)$/;
const FRONT_MATTER = '---';

/** A Mermaid text starts with its kind. Only its settings, its comments or the fence of its block can go before. */
export function isMermaid(lines) {
  const texts = lines.map(({ text }) => text.trim()).filter((text) => !BEFORE_MERMAID.test(text));
  const end = texts[0] === FRONT_MATTER ? texts.indexOf(FRONT_MATTER, 1) : -1;
  return MERMAID_START.test(texts[end + 1] ?? '');
}

// What PlantUML understands, but is also in data, in code, in a log or in a letter.
const SEEN_ELSEWHERE = [
  /^(?:"[^"]*"|'[^']*'|(?:--)?[\p{L}\p{N}_.$]+(?:-[\p{L}\p{N}_.$]+)*)\s*:(?!:)/u,
  /^[^\s=]+\s*=[^=>]/,
  // One word, a web address or `[name]`, but not `A->B` nor the step `:pay;`.
  /^(?!:)(?!.*(?:--|->|<-|\.\.))\S+$/,
  /^[^\p{L}\p{N}]*$/u,
  /^(?:title|header|footer|caption|legend|note|scale|skin|hide|show|remove|restore|set|namespace)\b/i,
  /^package\b[^"{]*$/i,
  /^(?:create|return|end|else|break|group|loop|opt|alt|par|critical|repeat|if|while|switch|case)\b/i,
];
const TYPE = /^(?:(?:abstract|static|public|private)\s+)*(?:class|interface|enum|struct|record|protocol|exception)\b/i;
const CODE = /^[^:].*[;,]$|(?:\)|=>)\s*\{$|^(?:import|export|func|fn|def|let|var|const|return|using)\s/;

/** @param understood the lines that were understood, @param unknown the number of those that were not */
export function isPlantUml(lines, { understood, unknown }) {
  const isCode = lines.some(({ text }) => CODE.test(text));
  const proofs = understood.filter(({ text }) => {
    return !SEEN_ELSEWHERE.some((pattern) => pattern.test(text)) && !(isCode && TYPE.test(text));
  });
  return proofs.length > unknown;
}
