// Writes tools/vendor/libphonenumber/numbering.js, the only part of the data that the page downloads.
import { numberingOf } from "./masks.js";

const NO_DIFFERENCE = "=";

function writeCountry({ id, code, trunk, mobile, landline }) {
  const landlines = landline ? landline.join(";") : NO_DIFFERENCE;
  return [id, code, trunk, mobile.join(";"), landlines].join(":");
}

export function writeNumbering({ version, territories }) {
  const countries = territories.map((territory) => numberingOf(territory, territories));
  // The country that gives its formats to a calling code goes before the others that share it.
  const sorted = countries.toSorted((a, b) => b.isMain - a.isMain);
  return `// From PhoneNumberMetadata.xml of libphonenumber ${version}, by The Libphonenumber Authors, under the Apache License 2.0.
// Changed: scripts/phones/update.js leaves only some ranges of each country. Do not edit it by hand.
// Each line is country:calling code:prefix inside the country:mobiles:landlines. An = says that a number of that
// country can be either. The numbers are masks, as in tools/phone-masks.js.
export default \`
${sorted.map(writeCountry).join("\n")}
\`;
`;
}
