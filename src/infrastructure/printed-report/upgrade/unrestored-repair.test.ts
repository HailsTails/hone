import { describe, expect, it } from "vitest";

import type { Unrestored } from "../../../application/ports/upgrade/proof-outcome.ts";
import { mapUnrestoredToRepair, type UnrestoredRepair } from "./unrestored-repair.ts";

describe("mapUnrestoredToRepair", () => {
  it.each<{ readonly written: Unrestored["written"]; readonly expected: UnrestoredRepair }>([
    { written: "file-created", expected: "delete-file" },
    { written: "directory-created", expected: "delete-folder" },
    { written: "file-replaced", expected: "restore-file" },
    { written: "file-removed", expected: "restore-file" },
  ])("asks for $expected after $written", ({ written, expected }) => {
    const repair = mapUnrestoredToRepair({ written });

    expect(repair).toBe(expected);
  });
});
