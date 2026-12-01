import { expect, it, vi } from "vitest";

import { readInputStream } from "./standard-input.ts";

it("reads the full input as UTF-8 across stream chunks", async () => {
  const input = {
    setEncoding: vi.fn(),
    toArray: vi.fn().mockResolvedValue(["first\r\n", "second\n"]),
  };

  const read = await readInputStream(input);

  expect(input.setEncoding).toHaveBeenCalledWith("utf8");
  expect(read).toBe("first\r\nsecond\n");
});
