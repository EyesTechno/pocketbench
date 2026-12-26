// Small PDFs for the tests, written by hand.
const bytesOf = (text) => Uint8Array.from(text, (character) => character.charCodeAt(0));

// Writes the objects, whose numbers start at 1, with an index. `trailer` goes with Root.
export function writeSample(objects, trailer = "") {
  let text = "%PDF-1.4\n";
  const places = objects.map((object, i) => {
    const at = text.length;
    text += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(at).padStart(10, "0")} 00000 n \n`;
  });
  const index = text.length;
  text += `xref\n0 ${places.length + 1}\n0000000000 65535 f \n${places.join("")}`;
  text += `trailer\n<</Size ${places.length + 1}/Root 1 0 R${trailer}>>\nstartxref\n${index}\n%%EOF\n`;
  return bytesOf(text);
}

export const sampleFile = (name, bytes) => new File([bytes], name, { type: "application/pdf", lastModified: 0 });

// Three pages. The first one has a link to the third one, each one has a field, and the size comes from the group.
// `name` is in the text of each page.
export function threePages(name, trailer) {
  const streams = [1, 2, 3].map((page) => {
    const content = `BT /F1 40 Tf 20 100 Td (${name} ${page}) Tj ET`;
    return `<</Length ${content.length}>>\nstream\n${content}\nendstream`;
  });
  const page = (i, more = "") =>
    `<</Type/Page/Parent 2 0 R/Contents ${6 + i} 0 R/Annots[${10 + i} 0 R${more}]/Resources<</Font<</F1 9 0 R>>>>>>`;
  const field = (i) =>
    `<</Type/Annot/Subtype/Widget/FT/Tx/T(field${i + 1})/V(value ${name} ${i + 1})/Rect[20 20 120 40]/P ${3 + i} 0 R>>`;
  return writeSample(
    [
      "<</Type/Catalog/Pages 2 0 R/Outlines 14 0 R/AcroForm<</Fields[10 0 R 11 0 R 12 0 R]/DA(/F1 12 Tf 0 g)>>>>",
      "<</Type/Pages/Kids[3 0 R 4 0 R 5 0 R]/Count 3/MediaBox[0 0 300 200]>>",
      page(0, " 13 0 R"),
      page(1),
      page(2),
      ...streams,
      "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
      ...[0, 1, 2].map(field),
      "<</Type/Annot/Subtype/Link/Rect[20 150 120 170]/A<</S/GoTo/D[5 0 R/Fit]>>>>",
      "<</First 15 0 R/Last 16 0 R/Count 2>>",
      "<</Title(First)/Parent 14 0 R/Next 16 0 R/Dest[3 0 R/Fit]>>",
      "<</Title(Last)/Parent 14 0 R/Prev 15 0 R/Dest[5 0 R/Fit]>>",
    ],
    trailer,
  );
}
