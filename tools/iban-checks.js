// The check digits of an IBAN and those that some countries add to their account numbers.
import { twoDigits } from "./texts.js";

// The remainder of a long number, digit by digit. A letter counts as two digits: A is 10 and Z is 35.
function remainder(text) {
  const digits = text.replace(/[A-Z]/g, (letter) => letter.charCodeAt(0) - 55);
  return [...digits].reduce((rest, digit) => (rest * 10 + Number(digit)) % 97, 0);
}

// ISO 13616 and ISO 7064 (97-10): with the country and 00 at the end, what is missing to 98.
export const ibanCheck = (country, account) => twoDigits(98 - remainder(`${account}${country}00`));

// Multiplies each digit by its weight. The weights start again when they run out.
const weigh = (digits, weights) =>
  [...digits].reduce((sum, digit, place) => sum + Number(digit) * weights[place % weights.length], 0);

const missingToTen = (sum) => (10 - (sum % 10)) % 10;
// With 11 there is a remainder that one digit cannot fix: those accounts do not exist.
const missingToEleven = (sum) => {
  const missing = (11 - (sum % 11)) % 11;
  return missing === 10 ? undefined : missing;
};

const isoKey = (digits) => twoDigits(98 - remainder(`${digits}00`));
const frenchKey = (digits) => twoDigits(97 - remainder(`${digits}00`));
const belgianKey = (digits) => twoDigits(remainder(digits) || 97);

// Luhn: every other digit counts double, from the last one.
function luhn(digits) {
  const values = [...digits].reverse().map((digit, place) => (place % 2 ? Number(digit) : digit * 2));
  return missingToTen(values.reduce((sum, value) => sum + (value > 9 ? value - 9 : value), 0));
}

// ISO 7064 (11, 10), for Croatia.
function croatianDigit(digits) {
  let rest = 10;
  for (const digit of digits) rest = (((rest + Number(digit)) % 10 || 10) * 2) % 11;
  return (11 - rest) % 10;
}

// The letter of Italy: the digits in odd places count as in this table, and the others as they are.
const ITALIAN = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21];
function italianLetter(digits) {
  const values = [...digits].map((digit, place) => (place % 2 ? Number(digit) : ITALIAN[digit]));
  return String.fromCharCode("A".charCodeAt(0) + (values.reduce((sum, value) => sum + value) % 26));
}

function spanishDigit(text) {
  const missing = 11 - (weigh(text, [1, 2, 4, 8, 5, 10, 9, 7, 3, 6]) % 11);
  if (missing === 11) return 0;
  return missing === 10 ? 1 : missing;
}

// The first digit is for the bank and branch, and the second for the account.
export const spanishCheck = (bank, account) => `${spanishDigit(`00${bank}`)}${spanishDigit(account)}`;

const estonianDigit = (digits) => missingToTen(weigh([...digits].reverse(), [7, 3, 1]));
const albanianDigit = (digits) => missingToTen(weigh(digits, [9, 7, 3, 1]));
const polishDigit = (digits) => missingToTen(weigh(digits, [3, 9, 7, 1]));

// The old accounts of the post office start with 0000, and their digit is that of Luhn. Some programs check them so,
// and others like the rest of the accounts, so here they only exist when both give the same digit:
// https://arthurdejong.org/python-stdnum/doc/stdnum.no.kontonr
function norwegianDigit(digits) {
  const digit = missingToEleven(weigh(digits, [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]));
  const isOfThePost = digits.startsWith("0000");
  return isOfThePost && digit !== luhn(digits) ? undefined : digit;
}

const dutchDigit = (digits) => missingToEleven(weigh(digits, [10, 9, 8, 7, 6, 5, 4, 3, 2]));
const czechPrefixDigit = (digits) => missingToEleven(weigh(digits, [10, 5, 8, 4, 2]));
const czechDigit = (digits) => missingToEleven(weigh(digits, [6, 3, 7, 9, 10, 5, 8, 4, 2]));

const atTheEnd = (key) => (account) => account.replace(/^(\d+)\?\?$/, (all, digits) => digits + key(digits));
const czech = (account) =>
  account.replace(
    /^(\d{4})(\d{5})\?(\d{9})\?$/,
    (all, bank, prefix, number) => bank + prefix + czechPrefixDigit(prefix) + number + czechDigit(number),
  );
const italian = (account) => account.replace(/^\?(\d+)$/, (all, digits) => italianLetter(digits) + digits);
const ofTheBank = (digitOf) => (account) => account.replace(/^(\d{7})\?/, (all, bank) => bank + digitOf(bank));

// What puts the check digits of each country in place of the question marks of an account. The result has "undefined"
// if there are none for it.
export const COMPLETE = {
  AL: ofTheBank(albanianDigit),
  BA: atTheEnd(isoKey),
  BE: atTheEnd(belgianKey),
  BI: atTheEnd(frenchKey),
  CZ: czech,
  DJ: atTheEnd(frenchKey),
  EE: (account) => account.replace(/^(\d\d)(\d+)\?$/, (all, bank, digits) => bank + digits + estonianDigit(digits)),
  ES: (account) =>
    account.replace(/^(\d{8})\?\?(\d{10})$/, (all, bank, number) => bank + spanishCheck(bank, number) + number),
  FI: (account) => account.replace(/^(\d+)\?$/, (all, digits) => digits + luhn(digits)),
  FR: atTheEnd(frenchKey),
  HR: (account) => account.replace(/(\d+)\?/g, (all, digits) => digits + croatianDigit(digits)),
  HU: (account) => account.replace(/(\d+)\?/g, (all, digits) => digits + albanianDigit(digits)),
  IT: italian,
  MC: atTheEnd(frenchKey),
  ME: atTheEnd(isoKey),
  MK: atTheEnd(isoKey),
  MR: atTheEnd(frenchKey),
  NL: (account) => account.replace(/(\d+)\?$/, (all, digits) => digits + dutchDigit(digits)),
  NO: (account) => account.replace(/^(\d+)\?$/, (all, digits) => digits + norwegianDigit(digits)),
  PL: ofTheBank(polishDigit),
  PT: atTheEnd(isoKey),
  RS: atTheEnd(isoKey),
  SI: atTheEnd(isoKey),
  SK: czech,
  SM: italian,
  ST: atTheEnd(isoKey),
  TL: atTheEnd(isoKey),
  TN: atTheEnd(frenchKey),
  XK: atTheEnd(isoKey),
};
