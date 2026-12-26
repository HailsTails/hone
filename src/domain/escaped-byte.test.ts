import { describe, expect, it } from "vitest";

import { createEscapedByte, mapEscapedByteToByte, splitEscapedBytes } from "./escaped-byte.ts";

describe("createEscapedByte", () => {
  it.each([
    { byte: 0x80, escaped: "\uDC80" },
    { byte: 0xff, escaped: "\uDCFF" },
  ])("holds byte $byte as a lone low surrogate", ({ byte, escaped }) => {
    const created = createEscapedByte({ byte });

    expect(created).toBe(escaped);
  });
});

describe("mapEscapedByteToByte", () => {
  it.each([
    { escaped: "\uDC80", byte: 0x80 },
    { escaped: "\uDCE9", byte: 0xe9 },
  ])("gives back the byte $escaped holds", ({ escaped, byte }) => {
    const mapped = mapEscapedByteToByte({ escaped });

    expect(mapped).toBe(byte);
  });
});

describe("splitEscapedBytes", () => {
  it.each([
    { text: "a\uDCE9b", parts: ["a", "\uDCE9", "b"] },
    { text: "\u{1F4A9}", parts: ["\u{1F4A9}"] },
    { text: "\uDCFF\uDC80", parts: ["", "\uDCFF", "", "\uDC80", ""] },
  ])(
    "splits $text at each lone escaped byte, never inside a paired character",
    ({ text, parts }) => {
      const split = splitEscapedBytes({ text });

      expect(split).toEqual(parts);
    },
  );
});
