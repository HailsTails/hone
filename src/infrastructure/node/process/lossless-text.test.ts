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
    { output: "a three-byte start cut short", bytes: [0xe2, 0x82, 0x61], text: "\uDCE2\uDC82a" },
    {
      output: "a four-byte start cut short",
      bytes: [0xf0, 0x9f, 0x98],
      text: "\uDCF0\uDC9F\uDC98",
    },
    { output: "an overlong form", bytes: [0xc0, 0xaf], text: "\uDCC0\uDCAF" },
    { output: "an encoded surrogate", bytes: [0xed, 0xa0, 0x80], text: "\uDCED\uDCA0\uDC80" },
  ])("keeps each byte of $output as an escaped byte", ({ bytes, text }) => {
    const decoded = mapBytesToText({ bytes: Uint8Array.from(bytes) });

    expect(decoded).toBe(text);
  });

  it("keeps valid text, a real U+FFFD and an invalid byte apart in one output", () => {
    const bytes = Uint8Array.from([
      0x61, 0x00, 0xef, 0xbf, 0xbd, 0x00, 0x7a, 0xff, 0x00, 0xc3, 0xa9,
    ]);

    const decoded = mapBytesToText({ bytes });

    expect(decoded).toBe("a\0\uFFFD\0z\uDCFF\0é");
  });
});
