import { describe, expect, it } from "vitest";

import { mapFileToVersionOnePieceLocations } from "./version-one-piece-location.ts";

const PLACE = { ruleSetRoot: "tools/acme", installRoot: "packages/hone" };

describe("mapFileToVersionOnePieceLocations", () => {
  it("places a piece under its discipline, which owns its piece folder and its rule's folder", () => {
    const file = "tools/acme/mechanisms/audit/PD-1/no-tmp-files.ts";

    const located = mapFileToVersionOnePieceLocations({ ...PLACE, file });

    expect(located).toEqual({
      outcome: "ok",
      value: [
        {
          file,
          ruleSetRoot: "tools/acme",
          engine: "walker",
          ownFolders: [
            ["tools/acme", "mechanisms", "audit", "PD-1"],
            ["tools/acme", "rules", "PD-1"],
          ],
        },
      ],
    });
  });

  it.each([
    "tools/acme/mechanisms/audit/PD-1/no-tmp-files.test.ts",
    "tools/acme/mechanisms/audit/PD-1/piece.json",
    "tools/acme/mechanisms/audit/helper.ts",
    "tools/acme/mechanisms/audit/runner/runner.ts",
    "src/a.ts",
  ])("does not list %s, which is no piece's file", (file) => {
    const located = mapFileToVersionOnePieceLocations({ ...PLACE, file });

    expect(located).toEqual({ outcome: "ok", value: [] });
  });

  it("refuses a folder that is no discipline id, as a named piece's would be", () => {
    const file = "tools/acme/mechanisms/walker/scratch-file/scratch-files/scratch-files.ts";

    const located = mapFileToVersionOnePieceLocations({ ...PLACE, file });

    expect(located).toEqual({
      outcome: "failed",
      error: { kind: "not-a-piece-folder", file, folder: "walker/scratch-file" },
    });
  });

  it("refuses an engine Hone does not have", () => {
    const file = "tools/acme/mechanisms/biome/PD-1/no-tmp-files.ts";

    const located = mapFileToVersionOnePieceLocations({ ...PLACE, file });

    expect(located).toEqual({
      outcome: "failed",
      error: { kind: "unknown-engine", file, engine: "biome" },
    });
  });
});
