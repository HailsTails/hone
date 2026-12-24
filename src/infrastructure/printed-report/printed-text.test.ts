import { describe, expect, it } from "vitest";

import { counted, onOneLine, quoted } from "./printed-text.ts";

describe("onOneLine", () => {
  it("prints a line feed as \\n and a carriage return as \\r", () => {
    const printedText = onOneLine({ text: "one\r\ntwo" });

    expect(printedText).toBe("one\\r\\ntwo");
  });
});

describe("quoted", () => {
  it("prints text as a JSON string, on one line", () => {
    const printedText = quoted({ text: 'says "no"\nthen stops' });

    expect(printedText).toBe('"says \\"no\\"\\nthen stops"');
  });

  it("prints a byte that was not UTF-8 as \\x and its hex, beside a real U+FFFD and a paired character", () => {
    const printedText = quoted({ text: "z\uDCFF\uFFFD\u{1F4A9}" });

    expect(printedText).toBe('"z\\xff\uFFFD\u{1F4A9}"');
  });

  it("keeps a backslash before a u as a backslash", () => {
    const printedText = quoted({ text: "\\udcff" });

    expect(printedText).toBe('"\\\\udcff"');
  });

  it.each([
    { control: "a delete", text: "a\u007Fb", printed: '"a\\u007fb"' },
    { control: "a C1 control", text: "a\u0085b", printed: '"a\\u0085b"' },
    { control: "a right-to-left override", text: "a\u202Eb", printed: '"a\\u202eb"' },
    { control: "a directional isolate", text: "a\u2066b", printed: '"a\\u2066b"' },
    { control: "a left-to-right mark", text: "a\u200Eb", printed: '"a\\u200eb"' },
    { control: "a right-to-left mark", text: "a\u200Fb", printed: '"a\\u200fb"' },
    { control: "an Arabic letter mark", text: "a\u061Cb", printed: '"a\\u061cb"' },
    { control: "a line separator", text: "a\u2028b", printed: '"a\\u2028b"' },
    { control: "a paragraph separator", text: "a\u2029b", printed: '"a\\u2029b"' },
  ])("prints $control escaped, so it can't hide or reorder the text", ({ text, printed }) => {
    const printedText = quoted({ text });

    expect(printedText).toBe(printed);
  });
});

describe("counted", () => {
  it.each([
    { count: 1, text: "1 debt record" },
    { count: 0, text: "0 debt records" },
    { count: 2, text: "2 debt records" },
  ])("counts $count of a noun", ({ count, text }) => {
    const printedText = counted({ count, noun: "debt record" });

    expect(printedText).toBe(text);
  });
});
