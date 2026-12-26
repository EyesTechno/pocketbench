// Makes the phone numbers of each country again from the data of libphonenumber. Download PhoneNumberMetadata.xml of
// a version from https://github.com/google/libphonenumber, and run:
//   node scripts/phones/update.js PhoneNumberMetadata.xml 9.0.46
import { readFileSync, writeFileSync } from "node:fs";
import { readMetadata } from "./metadata.js";
import { writeNumbering } from "./numbering.js";

const SOURCE = new URL("source.json", import.meta.url);
const NUMBERING = new URL("../../tools/vendor/libphonenumber/numbering.js", import.meta.url);

// One country in each line, to see what changes in a new version.
function writeSource({ version, territories }) {
  const lines = territories.map((territory) => `    ${JSON.stringify(territory)}`);
  return `{\n  "version": ${JSON.stringify(version)},\n  "territories": [\n${lines.join(",\n")}\n  ]\n}\n`;
}

const [path, version] = process.argv.slice(2);
if (!path || !version) throw new Error("Give the path of PhoneNumberMetadata.xml and its version");

const source = { version, territories: readMetadata(readFileSync(path, "utf8")) };
writeFileSync(SOURCE, writeSource(source));
writeFileSync(NUMBERING, writeNumbering(source));
