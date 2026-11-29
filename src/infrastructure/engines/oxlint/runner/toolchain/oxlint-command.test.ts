import { describe, expect, it } from "vitest";

import { measureWindowsOxlintArgument } from "./oxlint-command.ts";

describe("measureWindowsOxlintArgument", () => {
  it("counts surrounding quotes and an escaped trailing backslash", () => {
    const argument = "C:\\a b\\";

    const units = measureWindowsOxlintArgument(argument);

    expect(units).toBe(10);
  });
});
