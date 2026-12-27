// Which tools can open a text, the most likely first.

const MOST = 6; // Tools to offer.
const { raw } = String;

// "select id from users" and "select count(*) from users", but not "Select a gift from the list".
const COLUMNS = raw`([\w.]+|[^]{0,5000}[*,()][^]{0,5000})`;
const SQL_STARTS = [
  raw`select\s+${COLUMNS}\sfrom\s`,
  raw`insert\s+into\s`,
  raw`update\s+\S+\s+set\s`,
  raw`delete\s+from\s`,
  raw`create\s+(table|view|index)\s`,
  raw`with\s+\w+\s+as\s*\(`,
];
const SQL = new RegExp(raw`^(--.*\n\s*)*(${SQL_STARTS.join("|")})`, "i");

// "0 9 * * MON-FRI" or "@daily": minutes and hours have only numbers, and the other three parts can have names.
const CRON_NUMBERS = raw`[\d*][\d*/,-]*`;
const CRON_NAMES = raw`[\d*?A-Z][\w*/,?-]*`;
const CRON_WORDS = "@(yearly|annually|monthly|weekly|daily|hourly)";
const CRON = new RegExp(raw`^(${CRON_WORDS}|(${CRON_NUMBERS}\s+){2}(${CRON_NAMES}\s+){2}${CRON_NAMES})$`, "i");

// ".card > a { color: red" or "@media (min-width: 600px) {". The braces of code have no name and colon after them.
const CSS_COMMENTS = raw`(/\*[^]*?\*/\s*)*`;
const CSS_AT_RULE = raw`@(media|font-face|keyframes|layer|supports|import|charset)\b`;
const CSS_RULE = raw`(?!<)[^{};=]+\{\s*[\w-]+\s*:[^{}]+[;}]`;
const CSS = new RegExp(raw`^${CSS_COMMENTS}(${CSS_AT_RULE}|${CSS_RULE})`);

// Elements that XML does not use, or the start of a page.
const HTML = /^(<!doctype html|<(html|head|body|div|p|h[1-6]|ul|ol|table|article|section|main|span|a\s+href)[\s>])/i;

// A tool that has to start with other options goes as [id, values].
const decode = { mode: "decode" };
const KINDS = [
  [/^(Bearer\s+)?ey[\w-]+\.[\w-]+\.[\w-]*$/i, ["jwt"]],
  [/^(-----BEGIN CERTIFICATE|LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS)/, ["certificate"]], // Kubernetes writes it in Base64.
  [/^-----BEGIN [A-Z ]*KEY-----/, ["jwk"]],
  [/^(ssh-(rsa|ed25519|dss)|ecdsa-sha2-\S+|sk-\S+) /, ["sshKey"]],
  [/^curl\s/, ["curl"]],
  [/^(\$ )?(sudo )?docker (container )?run\s/, ["dockerRun"]],
  [/^(url\(\s*["']?)?data:/i, ["dataUrl"]],
  [/^(<\?xml[^>]*>\s*)?<svg[\s>]/i, ["svg", "xml"]],
  [/^@start[a-z]/, ["plantuml"]],
  [SQL, ["sql"]],
  [CSS, ["css"]],
  [HTML, ["htmlToMarkdown"]],
  [/^</, ["xml", "entities"]],
  [/^[a-z][a-z\d+.-]*:\/\/\S+$/i, ["url", "urlEncode"]],
  [/^[\da-f]{8}-([\da-f]{4}-){3}[\da-f]{12}$/i, ["uuidInspect", "idDate"]],
  [/^([\da-f]{24}|[\dA-HJKMNP-TV-Z]{26})$/i, ["idDate"]],
  [/^(\d{10}|\d{13}|\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:?\d\d)?)$/, ["timestamp", "idDate"]],
  [
    /^(#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|((rgb|hsl)a?|hwb|oklch|oklab|lab|lch|color)\([^()]*\))$/i,
    ["color", "scale", "contrast"],
  ],
  [/^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/, ["cidr"]],
  [/^(?=.*::|([\da-f]+:){7})[\da-f:]+(\/\d+)?$/i, ["ipv6"]],
  [CRON, ["cron"]],
  [/^v?\d+\.\d+\.\d+(-[\w.-]+)?(\+[\w.-]+)?$/, ["semver"]],
  [/%[\da-f]{2}/i, [["urlEncode", decode]]],
  [/&(#\d+|#x[\da-f]+|[a-z]+\d*);/i, [["entities", decode]]],
  [/^(export\s+)?[A-Z_][A-Z\d_]*=.*$/m, ["env"]],
  [/^(H4sI|1f ?8b ?08)[\w+/= -]*$/, [["gzip", { action: "open" }]]],
  [/^(?=[\s\S]{12})(?=[\s\S]*[A-Z\d+/=])[\w+/-]+={0,2}$/, [["base64", decode]]],
  [/^(---\s|[\w-]+:(\s|$))/m, ["yaml"]],
  [/^(#{1,6} \S.*|[-*] \[[ x]\] .*|```.*)$/m, ["markdown"]],
];

function isJson(text) {
  try {
    return typeof JSON.parse(text) === "object";
  } catch {
    return false;
  }
}

function toolsForJson(text, lines) {
  if (isJson(text)) return ["json", "jsonPath", "jsonTypes", "jsonDiff"];
  if (lines.length > 1 && lines.every((line) => !line.trim() || isJson(line))) return ["jsonLines"];
  return ["looseJson", "json"];
}

const toolsForKind = (text) => KINDS.filter(([pattern]) => pattern.test(text)).flatMap(([, tools]) => tools);

// Gives a list of [id, values], where the values are the options that the tool needs.
export function guess(source) {
  const text = source.trim();
  if (!text) return [];
  const lines = text.split("\n");
  const likely = /^[[{]/.test(text) ? toolsForJson(text, lines) : toolsForKind(text);
  // Anything can be counted or compared.
  const always = lines.length > 1 ? ["lines", "diff", "count"] : ["cases", "count"];
  const all = [...likely, ...always, "hash", "base64"].map((tool) => (typeof tool === "string" ? [tool, {}] : tool));
  const isFirst = ([id], i) => all.findIndex(([other]) => other === id) === i;
  return all.filter(isFirst).slice(0, MOST);
}
