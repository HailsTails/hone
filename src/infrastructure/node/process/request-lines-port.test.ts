import { describe, expect, it, vi } from "vitest";

import { createRequestLinesPort } from "./request-lines-port.ts";

describe("createRequestLinesPort", () => {
  it("reads each whole line in order, across chunks, as UTF-8, then reads the end", async () => {
    const setEncoding = vi.fn();
    const next = vi
      .fn<AsyncIterator<string>["next"]>()
      .mockResolvedValueOnce({ done: false, value: "fir" })
      .mockResolvedValueOnce({ done: false, value: "st\nsec" })
      .mockResolvedValueOnce({ done: false, value: "ond\nthird\n" })
      .mockResolvedValueOnce({ done: false, value: "unended" })
      .mockResolvedValue({ done: true, value: undefined });
    const port = createRequestLinesPort({
      input: { setEncoding, [Symbol.asyncIterator]: () => ({ next }) },
    });

    const lines = [await port.read(), await port.read(), await port.read(), await port.read()];

    expect({ encodings: setEncoding.mock.calls, lines }).toEqual({
      encodings: [["utf8"]],
      lines: [
        { kind: "line", line: "first" },
        { kind: "line", line: "second" },
        { kind: "line", line: "third" },
        { kind: "ended" },
      ],
    });
  });
});
