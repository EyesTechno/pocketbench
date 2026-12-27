// Dumps written by other programs from the same bytes.
import test from "node:test";
import assert from "node:assert/strict";
import { hex } from "../tools/index.js";

const read = (dump) => {
  const parts = hex.run({ text: dump, mode: "decode", style: "plain" }, "en");
  const { value } = parts.find(({ label }) => label.en === "Bytes");
  return Buffer.from(value, "hex").toString("latin1");
};

test("reads od with its places in base 8, 16 and 10", () => {
  const rows = [
    " 48 6f 6c 61 2c 20 61 62 20 63 64 0d 0a 6c 69 6e",
    " 65 61 20 64 6f 73 20 64 65 20 33 32 20 62 79 74",
    " 65 73",
  ];
  const text = "Hola, ab cd\r\nlinea dos de 32 bytes";
  for (const places of [
    ["0000000", "0000020", "0000040", "0000042"],
    ["000000", "000010", "000020", "000022"],
    ["0000000", "0000016", "0000032", "0000034"],
  ]) {
    assert.equal(read(places.map((place, i) => place + (rows[i] ?? "")).join("\n")), text, places[1]);
  }
});

test("reads the pairs of od -x and hexdump, where the second byte goes first", () => {
  const dump = "0000000 6f48 616c 202c 6261 6320 0d64 6c0a 6e69\n0000020 6165 0073\n0000023";
  assert.equal(read(dump), "Hola, ab cd\r\nlineas");
});

test("puts back the rows that a dump leaves out", () => {
  const dump = [
    "00000000  61 62 63 64 65 66 67 68  69 6a 6b 6c 6d 6e 6f 70  |abcdefghijklmnop|",
    "*",
    "00000030  65 6e 64                                          |end|",
    "00000033",
  ].join("\n");
  assert.equal(read(dump), `${"abcdefghijklmnop".repeat(3)}end`);
  // Only in base 10 is this place a whole number of rows: in base 8 it is 52, and in base 16 it is 100.
  const zeros = `0000000${" 00".repeat(16)}\n*\n`;
  assert.equal(read(`${zeros}0000064`), "\0".repeat(64));
  // This one can be 64 bytes, 100 or 256.
  assert.throws(() => read(`${zeros}0000100`), /option -v/);
});

test("reads the packets of tcpdump and Wireshark", () => {
  const tcpdump = [
    "\t0x0000:  4745 5420 2f20 4854 5450 2f31 2e31 0d0a  GET./.HTTP/1.1..",
    "\t0x0010:  4163 6365 7074 3a20 2a2f 2a              Accept:.*/*",
  ].join("\n");
  assert.equal(read(tcpdump), "GET / HTTP/1.1\r\nAccept: */*");
  const wireshark = [
    "0000  47 45 54 20 2f 20 48 54 54 50 2f 31 2e 31 0d 0a   GET / HTTP/1.1..",
    "0010  61 62 20 63 64                                    ab cd",
  ].join("\r\n");
  assert.equal(read(wireshark), "GET / HTTP/1.1\r\nab cd");
});

test("does not take the characters for bytes when they look like them", () => {
  // xxd -c 4
  assert.equal(read("00000000: 6162 6364  abcd\n00000004: 6566 3031  ef01"), "abcdef01");
});

test("does not take bytes for the places of a dump", () => {
  assert.equal(read("0000 4865"), "\0\0He");
  assert.equal(read("4865 6c6c\n6f20 6162"), "Hello ab");
  assert.equal(read("48656c6c\n6f"), "Hello");
});
