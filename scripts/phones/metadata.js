// Reads PhoneNumberMetadata.xml of libphonenumber as text, and keeps what says which numbers exist and how to write
// them.

const KINDS = [
  ...["fixedLine", "mobile", "pager", "tollFree", "premiumRate", "sharedCost"],
  ...["personalNumber", "voip", "uan", "voicemail", "noInternationalDialling"],
];
// Satellites and other services without a country.
const NOWHERE = "001";

const withoutComments = (xml) => xml.replace(/<!--[\s\S]*?-->/g, "").replace(/<!DOCTYPE[\s\S]*?\]>/, "");
const withoutSpaces = (text) => text?.replace(/\s/g, "");

function readAttributes(text) {
  return Object.fromEntries(Array.from(text.matchAll(/(\w+)="([^"]*)"/g), ([, key, value]) => [key, value]));
}

function elements(xml, name) {
  const pattern = new RegExp(`<${name}(?: ([^>]*?))?(?:/>|>([\\s\\S]*?)</${name}>)`, "g");
  return Array.from(xml.matchAll(pattern), ([, attributes = "", content = ""]) => ({
    attributes: readAttributes(attributes),
    content,
  }));
}

const textOf = (xml, name) => elements(xml, name)[0]?.content;

function readKind(xml, name) {
  const [found] = elements(xml, name);
  if (!found) return undefined;
  return {
    pattern: withoutSpaces(textOf(found.content, "nationalNumberPattern")),
    example: textOf(found.content, "exampleNumber"),
  };
}

function readFormat({ attributes, content }) {
  return {
    pattern: withoutSpaces(attributes.pattern),
    // Each one is more exact than the one before, and the last one decides.
    start: withoutSpaces(elements(content, "leadingDigits").at(-1)?.content),
    local: textOf(content, "format"),
    abroad: textOf(content, "intlFormat"),
    rule: attributes.nationalPrefixFormattingRule,
  };
}

function readTerritory({ attributes, content }) {
  const kinds = KINDS.map((name) => [name, readKind(content, name)]);
  return {
    id: attributes.id,
    code: attributes.countryCode,
    isMain: attributes.mainCountryForCode === "true" || undefined,
    prefix: attributes.nationalPrefix,
    rule: attributes.nationalPrefixFormattingRule,
    kinds: Object.fromEntries(kinds.filter(([, kind]) => kind)),
    formats: elements(content, "numberFormat").map(readFormat),
  };
}

export function readMetadata(xml) {
  const territories = elements(withoutComments(xml), "territory").map(readTerritory);
  return territories.filter(({ id }) => id !== NOWHERE);
}
