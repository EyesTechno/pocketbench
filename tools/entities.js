import { LATER_NAMES } from "./entity-names.js";
import { fail } from "./fail.js";

// The entities of HTML 4 with their current values: the code of the first character, in hexadecimal, and the names of
// that one and the next ones.
const RUNS = `
  a0:nbsp,iexcl,cent,pound,curren,yen,brvbar,sect,uml,copy,ordf,laquo,not,shy,reg,macr,deg,plusmn,sup2,sup3,
    acute,micro,para,middot,cedil,sup1,ordm,raquo,frac14,frac12,frac34,iquest,Agrave,Aacute,Acirc,Atilde,Auml,
    Aring,AElig,Ccedil,Egrave,Eacute,Ecirc,Euml,Igrave,Iacute,Icirc,Iuml,ETH,Ntilde,Ograve,Oacute,Ocirc,
    Otilde,Ouml,times,Oslash,Ugrave,Uacute,Ucirc,Uuml,Yacute,THORN,szlig,agrave,aacute,acirc,atilde,auml,
    aring,aelig,ccedil,egrave,eacute,ecirc,euml,igrave,iacute,icirc,iuml,eth,ntilde,ograve,oacute,ocirc,
    otilde,ouml,divide,oslash,ugrave,uacute,ucirc,uuml,yacute,thorn,yuml
  152:OElig,oelig 160:Scaron,scaron 178:Yuml 192:fnof 2c6:circ 2dc:tilde
  391:Alpha,Beta,Gamma,Delta,Epsilon,Zeta,Eta,Theta,Iota,Kappa,Lambda,Mu,Nu,Xi,Omicron,Pi,Rho
  3a3:Sigma,Tau,Upsilon,Phi,Chi,Psi,Omega
  3b1:alpha,beta,gamma,delta,epsilon,zeta,eta,theta,iota,kappa,lambda,mu,nu,xi,omicron,pi,rho,sigmaf,sigma,
    tau,upsilon,phi,chi,psi,omega
  3d1:thetasym,upsih 3d6:piv 2002:ensp,emsp 2009:thinsp 200c:zwnj,zwj,lrm,rlm 2013:ndash,mdash
  2018:lsquo,rsquo,sbquo 201c:ldquo,rdquo,bdquo 2020:dagger,Dagger,bull 2026:hellip 2030:permil
  2032:prime,Prime 2039:lsaquo,rsaquo 203e:oline 2044:frasl 20ac:euro 2111:image 2118:weierp 211c:real
  2122:trade 2135:alefsym 2190:larr,uarr,rarr,darr,harr 21b5:crarr 21d0:lArr,uArr,rArr,dArr,hArr 2200:forall
  2202:part,exist 2205:empty 2207:nabla,isin,notin 220b:ni 220f:prod 2211:sum,minus 2217:lowast 221a:radic
  221d:prop,infin 2220:ang 2227:and,or,cap,cup,int 2234:there4 223c:sim 2245:cong 2248:asymp 2260:ne,equiv
  2264:le,ge 2282:sub,sup,nsub 2286:sube,supe 2295:oplus 2297:otimes 22a5:perp 22c5:sdot
  2308:lceil,rceil,lfloor,rfloor 27e8:lang,rang 25ca:loz 2660:spades 2663:clubs 2665:hearts,diams
`;

const NAMES = new Map([
  ["quot", 34],
  ["amp", 38],
  ["apos", 39],
  ["lt", 60],
  ["gt", 62],
]);

// The long runs take several lines, which end in a comma.
for (const run of RUNS.trim().replace(/,\s+/g, ",").split(/\s+/)) {
  const [first, names] = run.split(":");
  names.split(",").forEach((name, i) => NAMES.set(name, parseInt(first, 16) + i));
}

const CODES = new Map([...NAMES].map(([name, code]) => [code, name]));

// Every name that HTML reads, with its characters.
const CHARACTERS = new Map([...NAMES].map(([name, code]) => [name, String.fromCodePoint(code)]));

for (const run of LATER_NAMES.trim().split(/\s+/)) {
  const [codes, names] = run.split(":");
  const characters = String.fromCodePoint(...codes.split("+").map((code) => parseInt(code, 16)));
  for (const name of names.split(",")) CHARACTERS.set(name, characters);
}

// The oldest names also work without their semicolon: the ones of Latin-1 and these.
const OLDEST = new Set(["quot", "amp", "lt", "gt", "QUOT", "AMP", "LT", "GT", "COPY", "REG"]);
for (const [name, code] of NAMES) if (code >= 0xa0 && code <= 0xff) OLDEST.add(name);
const LONGEST_OLDEST = 6;

// HTML reads the codes 128 to 159 as Windows-1252, and replaces codes that are not characters.
const WINDOWS = "€\x81‚ƒ„…†‡ˆ‰Š‹Œ\x8dŽ\x8f\x90‘’“”•–—˜™š›œ\x9džŸ";

function characterOf(code) {
  if (code >= 128 && code < 160) return WINDOWS[code - 128];
  const isHalf = code >= 0xd800 && code < 0xe000;
  return !code || code > 0x10ffff || isHalf ? "\ufffd" : String.fromCodePoint(code);
}

function encode(text, all) {
  // Codes 128 to 159 have no escape: HTML would read them as other characters.
  return text.replace(all ? /[&<>"']|[^\0-\x9f]/gu : /[&<>"']/g, (character) => {
    if (character === "'") return "&#39;";
    const code = character.codePointAt(0);
    return `&${CODES.get(code) ?? `#x${code.toString(16).toUpperCase()}`};`;
  });
}

// The oldest name with which this one starts: "copy" in "copy2026".
function findOldest(name) {
  for (let length = LONGEST_OLDEST; length > 1; length--) {
    const start = name.slice(0, length);
    if (OLDEST.has(start)) return start;
  }
}

// "&copy;", "&copy", "&#169;" or "&#xA9;"
const REFERENCE = /&(?:#x([0-9a-f]+);?|#(\d+);?|([a-z][a-z0-9]*)(;?)(=?))/gi;

// Reads a text as browsers do. In an attribute, a name without its semicolon can be part of an address: ?a=1&copy=2
export function decode(text, isAttribute = false) {
  return text.replace(REFERENCE, (whole, hex, decimal, name, semicolon, equals) => {
    if (hex) return characterOf(parseInt(hex, 16));
    if (decimal) return characterOf(Number(decimal));
    if (semicolon && CHARACTERS.has(name)) return CHARACTERS.get(name) + equals;
    const oldest = findOldest(name);
    if (!oldest) return whole;
    const rest = whole.slice(1 + oldest.length);
    return isAttribute && /^[a-z0-9=]/i.test(rest) ? whole : CHARACTERS.get(oldest) + rest;
  });
}

export default {
  name: { en: "HTML entities", es: "Entidades HTML" },
  about: {
    en: "Escape text for HTML, or turn &amp; and the like back into text",
    es: "Escapa texto para HTML, o convierte &amp; y similares en texto",
  },
  category: "encode",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Text", es: "Texto" },
      example: '<a title="Café">Fish & chips</a>',
    },
    {
      id: "mode",
      type: "select",
      label: { en: "Action", es: "Acción" },
      options: { encode: { en: "Escape", es: "Escapar" }, decode: { en: "Unescape", es: "Quitar el escape" } },
    },
    {
      id: "all",
      type: "checkbox",
      label: { en: "Escape accents and symbols too", es: "Escapar también tildes y símbolos" },
    },
  ],

  run({ text, mode, all }) {
    if (mode !== "encode") return decode(text);
    if (all && !text.isWellFormed()) {
      throw fail(
        "The text has half of a character, such as a cut emoji.",
        "El texto tiene medio carácter, como un emoji cortado.",
      );
    }
    return encode(text, all);
  },
};
