import { describe, expect, it } from "vitest";

import { mapChunkToLines } from "./text-lines.ts";

describe("mapChunkToLines", () => {
  it.each([
    { named: "a chunk with no line end", pending: "ab", chunk: "cd", lines: [], rest: "abcd" },
    { named: "a chunk ending a line", pending: "ab", chunk: "cd\n", lines: ["abcd"], rest: "" },
    {
      named: "a chunk ending two lines and starting a third",
      pending: "ab",
      chunk: "c\nd\nef",
      lines: ["abc", "d"],
      rest: "ef",
    },
    { named: "an empty line", pending: "", chunk: "\n", lines: [""], rest: "" },
  ] as const)("splits $named", ({ pending, chunk, lines, rest }) => {
    const split = mapChunkToLines({ pending, chunk });

    expect(split).toEqual({ lines, pending: rest });
  });
});
