import { describe, expect, it } from "vitest";

import { measurePosixOxlintArgument } from "./posix-argument.ts";

describe("measurePosixOxlintArgument", () => {
  it("counts the argument's bytes, its terminating null and its pointer", () => {
    const argument = "src/é.ts";

    const bytes = measurePosixOxlintArgument(argument);

    expect(bytes).toBe(18);
  });
});
