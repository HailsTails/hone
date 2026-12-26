import { describe, expect, it } from "vitest";

import { mapBytesToText } from "./lossless-text.ts";

describe("mapBytesToText", () => {
  it.each([
    { output: "ASCII", bytes: [0x73, 0x72, 0x63, 0x2f, 0x61, 0x2e, 0x74, 0x73], text: "src/a.ts" },
    { output: "a two-byte letter", bytes: [0x63, 0x61, 0x66, 0xc3, 0xa9], text: "café" },
    { output: "a four-byte character", bytes: [0xf0, 0x9f, 0x98, 0x80], text: "\u{1F600}" },
    { output: "a U+FFFD that is really there", bytes: [0x61, 0xef, 0xbf, 0xbd], text: "a\uFFFD" },
    { output: "a leading byte order mark", bytes: [0xef, 0xbb, 0xbf, 0x61], text: "\uFEFFa" },
  ])("decodes $output as it is", ({ bytes, text }) => {
    const decoded = mapBytesToText({ bytes: Uint8Array.from(bytes) });

    expect(decoded).toBe(text);
  });

  it.each([
    { output: "a lone byte", bytes: [0x7a, 0xff, 0x2e], text: "z\uDCFF." },
    { output: "a stray continuation byte", bytes: [0x80, 0x61], text: "\uDC80a" },
    { output: "a three-byte start cut short", bytes: [0xe2, 0xbf, 0x61], text: "\uDCE2\uDCBFa" },
    {
      output: "a four-byte start cut short",
      bytes: [0xf0, 0x9f, 0x98],
      text: "\uDCF0\uDC9F\uDC98",
    },
    { output: "an overlong form", bytes: [0xc0, 0xaf], text: "\uDCC0\uDCAF" },
    { output: "an encoded surrogate", bytes: [0xed, 0xa0, 0x80], text: "\uDCED\uDCA0\uDC80" },
    { output: "a three-byte overlong start", bytes: [0xe0, 0x80, 0x61], text: "\uDCE0\uDC80a" },
    {
      output: "a three-byte start cut short after its second byte",
      bytes: [0xe0, 0xa0, 0x61],
      text: "\uDCE0\uDCA0a",
    },
    {
      output: "an encoded surrogate start before valid text",
      bytes: [0xed, 0xa0, 0x61],
      text: "\uDCED\uDCA0a",
    },
    { output: "a four-byte overlong start", bytes: [0xf0, 0x80, 0x61], text: "\uDCF0\uDC80a" },
    { output: "a start past U+10FFFF", bytes: [0xf4, 0x90, 0x61], text: "\uDCF4\uDC90a" },
    {
      output: "a four-byte start at U+10FFFF's lead cut short",
      bytes: [0xf4, 0x80, 0x61],
      text: "\uDCF4\uDC80a",
    },
    {
      output: "a cut-short start of the last three-byte block",
      bytes: [0xef, 0xbf, 0x61],
      text: "\uDCEF\uDCBFa",
    },
    {
      output: "a cut-short start of a middle four-byte block",
      bytes: [0xf3, 0x80, 0x61],
      text: "\uDCF3\uDC80a",
    },
    {
      output: "a four-byte start of two before a two-byte letter",
      bytes: [0xf0, 0x9f, 0xc3, 0xa9],
      text: "\uDCF0\uDC9Fé",
    },
    {
      output: "an encoded-surrogate block start cut short",
      bytes: [0xed, 0x80, 0x61],
      text: "\uDCED\uDC80a",
    },
    { output: "a two-byte start before a letter", bytes: [0xc3, 0x41], text: "\uDCC3A" },
    {
      output: "a four-byte start of two before a letter",
      bytes: [0xf0, 0x9f, 0x41],
      text: "\uDCF0\uDC9FA",
    },
    {
      output: "a four-byte start of three before a letter",
      bytes: [0xf0, 0x9f, 0x98, 0x41],
      text: "\uDCF0\uDC9F\uDC98A",
    },
  ])("keeps each byte of $output as an escaped byte", ({ bytes, text }) => {
    const decoded = mapBytesToText({ bytes: Uint8Array.from(bytes) });

    expect(decoded).toBe(text);
  });

  it("finds an invalid byte after a letter that takes more than one byte", () => {
    const bytes = Uint8Array.from([
      0x63, 0x61, 0x66, 0xc3, 0xa9, 0x2f, 0x7a, 0xff, 0x2e, 0x74, 0x73,
    ]);

    const decoded = mapBytesToText({ bytes });

    expect(decoded).toBe("café/z\uDCFF.ts");
  });

  it("keeps valid text, a real U+FFFD and an invalid byte apart in one output", () => {
    const bytes = Uint8Array.from([
      0x61, 0x00, 0xef, 0xbf, 0xbd, 0x00, 0x7a, 0xff, 0x00, 0xc3, 0xa9,
    ]);

    const decoded = mapBytesToText({ bytes });

    expect(decoded).toBe("a\0\uFFFD\0z\uDCFF\0é");
  });
});
