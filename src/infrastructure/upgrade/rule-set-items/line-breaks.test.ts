import { describe, expect, it } from "vitest";

import { mapBrokenToFileText, mapFileTextToBroken } from "./line-breaks.ts";

describe("mapFileTextToBroken", () => {
  it.each([
    {
      name: "Unix line ends",
      fileText: "a\n\nb\n",
      expected: { text: "a\n\nb\n", lineBreak: "\n" },
    },
    {
      name: "Windows line ends",
      fileText: "a\r\n\r\nb\r\n",
      expected: { text: "a\n\nb\n", lineBreak: "\r\n" },
    },
    {
      name: "both, going by the first",
      fileText: "a\nb\r\n",
      expected: { text: "a\nb\n", lineBreak: "\n" },
    },
    { name: "no line end", fileText: "a", expected: { text: "a", lineBreak: "\n" } },
  ] as const)("reads a file with $name", ({ fileText, expected }) => {
    const broken = mapFileTextToBroken({ fileText });

    expect(broken).toEqual(expected);
  });
});

describe("mapBrokenToFileText", () => {
  it("ends every line the way the file it came from did", () => {
    const text = "a\n\nb\n";

    const fileText = mapBrokenToFileText({ text, lineBreak: "\r\n" });

    expect(fileText).toBe("a\r\n\r\nb\r\n");
  });
});
