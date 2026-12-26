// Which tools can open a text, the most likely first, with the options they need. A result is [id, values].
const isJson = (text) => { try { return typeof JSON.parse(text) === "object"; } catch { return false; } };
const decode = { mode: "decode" };

const KINDS = [
  [/^(Bearer\s+)?ey[\w-]+\.[\w-]+\.[\w-]*$/i, ["jwt"]],
  [/^-----BEGIN CERTIFICATE/, ["certificate"]],
  [/^-----BEGIN [A-Z ]*KEY-----/, ["jwk"]],
  [/^(ssh-(rsa|ed25519|dss)|ecdsa-sha2-\S+|sk-\S+) /, ["sshKey"]],
  [/^curl\s/, ["curl"]],
  [/^(url\(\s*["']?)?data:/i, ["dataUrl"]],
  [/^(<\?xml[^>]*>\s*)?<svg[\s>]/i, ["svg", "xml"]],
  [/^(--.*\n\s*)*(select\s+([\w.]+|[^]{0,5000}[*,()][^]{0,5000})\sfrom\s|insert\s+into\s|update\s+\S+\s+set\s|delete\s+from\s|create\s+(table|view|index)\s|with\s+\w+\s+as\s*\()/i, ["sql"]],
  [/^</, ["xml", "entities"]],
  [/^[a-z][a-z\d+.-]*:\/\/\S+$/i, ["url", "urlEncode"]],
  [/^[\da-f]{8}-([\da-f]{4}-){3}[\da-f]{12}$/i, ["uuidInspect", "idDate"]],
  [/^([\da-f]{24}|[\dA-HJKMNP-TV-Z]{26})$/i, ["idDate"]],
  [/^(\d{10}|\d{13}|\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:?\d\d)?)$/, ["timestamp", "idDate"]],
  [/^(#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|(rgb|hsl|oklch|oklab|lab|lch)a?\([^()]*\))$/i, ["color", "scale", "contrast"]],
  [/^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/, ["cidr"]],
  [/^(?=.*::|([\da-f]+:){7})[\da-f:]+(\/\d+)?$/i, ["ipv6"]],
  [/^(@(yearly|annually|monthly|weekly|daily|hourly)|([\d*][\d*\/,-]*\s+){2}([\d*?A-Z][\w*\/,?-]*\s+){2}[\d*?A-Z][\w*\/,?-]*)$/i, ["cron"]],
  [/^v?\d+\.\d+\.\d+(-[\w.-]+)?(\+[\w.-]+)?$/, ["semver"]],
  [/%[\da-f]{2}/i, [["urlEncode", decode]]],
  [/&(#\d+|#x[\da-f]+|[a-z]+\d*);/i, [["entities", decode]]],
  [/^(export\s+)?[A-Z_][A-Z\d_]*=.*$/m, ["env"]],
  [/^(?=[\s\S]{12})(?=[\s\S]*[A-Z\d+/=])[\w+/-]+={0,2}$/, [["base64", decode]]],
  [/^(---\s|[\w-]+:(\s|$))/m, ["yaml"]],
  [/^(#{1,6} \S.*|[-*] \[[ x]\] .*|```.*)$/m, ["markdown"]],
];

export function guess(source) {
  const text = source.trim(), lines = text.split("\n");
  if (!text) return [];
  let found = KINDS.filter(([pattern]) => pattern.test(text)).flatMap(([, tools]) => tools);
  if (/^[[{]/.test(text)) found = isJson(text) ? ["json", "jsonPath", "jsonTypes", "jsonDiff"] : lines.length > 1 && lines.every((line) => !line.trim() || isJson(line)) ? ["jsonLines"] : ["looseJson", "json"];
  // Anything can be counted or compared.
  const list = [...found, ...(lines.length > 1 ? ["lines", "diff", "count"] : ["cases", "count"]), "hash", "base64"].map((entry) => (typeof entry === "string" ? [entry, {}] : entry));
  return list.filter(([id], i) => list.findIndex(([other]) => other === id) === i).slice(0, 6);
}
