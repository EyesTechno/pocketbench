// The numbers that each regulator keeps for films, series and books, so that nobody has them. They are masks, as in
// tools/phone-masks.js. Only add a country with the document where its regulator says so.

// 555-0100 to 555-0199, in the area codes of the United States and Canada:
// https://nanpa.com/sites/default/files/2024-07/ATIS-0300115.pdf
const fictional = (areas) => ({ any: areas.map((area) => `(${area}) 555-01##`) });

const AREAS = {
  US: [
    ...["202", "206", "212", "213", "303", "305", "312", "404"],
    ...["415", "512", "602", "617", "702", "713", "718"],
  ],
  CA: ["204", "306", "403", "416", "418", "506", "514", "604", "613", "780", "902", "905"],
  PR: ["787", "939"],
};

export const RESERVED = {
  US: fictional(AREAS.US),
  CA: fictional(AREAS.CA),
  PR: fictional(AREAS.PR),

  // https://www.ofcom.org.uk/phones-and-broadband/phone-numbers/numbers-for-drama
  GB: { mobile: ["07700 900###"], landline: ["020 7946 0###"] },

  // "Numéros pour œuvres audiovisuelles", page 54: https://www.arcep.fr/uploads/tx_gsavis/25-2215.pdf
  FR: {
    mobile: ["06 39 98 ## ##"],
    landline: ["01 99 00 ## ##", "02 61 91 ## ##", "03 53 01 ## ##", "04 65 71 ## ##", "05 36 49 ## ##"],
  },

  // "Rufnummern für Medienproduktionen":
  // https://www.bundesnetzagentur.de/DE/Fachthemen/Telekommunikation/Nummerierung/_DL/mittlg148_2021.pdf
  DE: {
    mobile: ["0171 39200##", "0176 040690##"],
    landline: ["030 23125###", "069 90009###", "040 66969###", "0221 4710###", "089 99998###"],
  },

  // "Reserved for drama", pages 55 and following: https://www.comreg.ie/media/2021/07/ComReg-15136R3.pdf
  IE: { mobile: ["089 011 0###"], landline: ["(020) 91# ####"] },
};
