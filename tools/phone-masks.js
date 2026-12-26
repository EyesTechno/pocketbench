// A mask is a number as it is written in its country, with # for the digits that can be any: "020 7946 0###".
// When the page cannot work out how it is written abroad, that goes after a bar: "011 15-####-####|9 11 #### ####".

const [HOME, ABROAD] = [0, 1];

export const maskAtHome = (mask) => mask.split("|")[HOME];

// Without the calling code. `trunk` is what goes before a number only inside its country, such as the 0 of 020.
export function maskAbroad(mask, trunk) {
  const written = mask.split("|")[ABROAD];
  if (written) return written;
  const groups = mask.replace(/[^\d#]+/g, " ").trim();
  return groups.startsWith(trunk) ? groups.slice(trunk.length).trim() : groups;
}

export const countNumbers = (mask) => 10 ** maskAtHome(mask).replace(/[^#]/g, "").length;

export const fillMask = (mask, nextDigit) => mask.replace(/#/g, nextDigit);
