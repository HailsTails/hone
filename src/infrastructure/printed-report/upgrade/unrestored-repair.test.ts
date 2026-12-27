import { describe, expect, it } from "vitest";

import { mapUnrestoredToRepair } from "./unrestored-repair.ts";

describe("mapUnrestoredToRepair", () => {
  it.each([
    { written: "file-created", expected: "delete-file" },
    { written: "directory-created", expected: "delete-folder" },
    { written: "file-replaced", expected: "restore-file" },
    { written: "file-removed", expected: "restore-file" },
    { written: "broken-link-removed", expected: "restore-file" },
  ] as const)("asks for $expected after $written", ({ written, expected }) => {
    const repair = mapUnrestoredToRepair({ written });

    expect(repair).toBe(expected);
  });
});
