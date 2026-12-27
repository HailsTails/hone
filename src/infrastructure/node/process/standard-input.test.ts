import { expect, it, vi } from "vitest";

import { readInputStream } from "./standard-input.ts";

it("reads the full input as UTF-8 across stream chunks", async () => {
  const input = {
    isTTY: false,
    setEncoding: vi.fn(),
    toArray: vi.fn().mockResolvedValue(["first\r\n", "second\n"]),
  };

  const read = await readInputStream(input);

  expect(input.setEncoding).toHaveBeenCalledWith("utf8");
  expect(read).toEqual({ kind: "piped", text: "first\r\nsecond\n" });
});

it("reads nothing from a terminal, telling the caller no program piped its input", async () => {
  const input = { isTTY: true, setEncoding: vi.fn(), toArray: vi.fn() };

  const read = await readInputStream(input);

  expect(read).toEqual({ kind: "terminal" });
  expect(input.toArray).not.toHaveBeenCalled();
});
