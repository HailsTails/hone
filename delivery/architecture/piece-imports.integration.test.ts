import { assert, describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { mapImportsToPieceFindings } from "../../src/infrastructure/content-files/import-boundaries/piece-import-rules.ts";
import { mapFileToNamedPieceLocations } from "../../src/infrastructure/content-files/import-boundaries/piece-location.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { mapFileToVersionOnePieceLocations } from "../../src/infrastructure/upgrade/version-one-rule-sets/version-one-piece-location.ts";
import { readRepositoryWrittenImports } from "./source-imports.ts";

describe("what this repository's pieces import", () => {
  it("stays inside each piece's reach, Hone's own and the probe rule set's", async () => {
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", ".."] }),
    );
    const files = await readRepositoryWrittenImports({ repoRoot });
    assert(files.outcome === "ok", "the repository's source files read");
    const fileText = createDefaultFileTextPort({});
    const eslintPackages = fileText.read({
      path: path.join({
        segments: [repoRoot, "src/infrastructure/engines/eslint/runner/piece-type-packages.json"],
      }),
    });
    assert(eslintPackages.outcome === "ok");
    const oxlintPackages = fileText.read({
      path: path.join({
        segments: [repoRoot, "src/infrastructure/engines/oxlint/runner/piece-type-packages.json"],
      }),
    });
    assert(oxlintPackages.outcome === "ok");
    const walkerPackages = fileText.read({
      path: path.join({
        segments: [repoRoot, "src/infrastructure/engines/walker/runner/piece-type-packages.json"],
      }),
    });
    assert(walkerPackages.outcome === "ok");

    const findings = mapImportsToPieceFindings({
      path,
      installRoot: ".",
      ruleSets: [
        { root: ".", mapFileToLocations: mapFileToNamedPieceLocations },
        {
          root: "src/infrastructure/upgrade/version-one-rule-sets/probe-rule-set",
          mapFileToLocations: mapFileToVersionOnePieceLocations,
        },
      ],
      files: files.value,
      typePackageTexts: {
        "src/infrastructure/engines/eslint/runner/piece-type-packages.json": eslintPackages.value,
        "src/infrastructure/engines/oxlint/runner/piece-type-packages.json": oxlintPackages.value,
        "src/infrastructure/engines/walker/runner/piece-type-packages.json": walkerPackages.value,
      },
    });

    expect(findings).toEqual({
      outcome: "ok",
      value: {
        pieces: expect.arrayContaining([
          {
            file: "src/infrastructure/engines/walker/authored-class-or-this/class-keyword/class-syntax.ts",
            ruleSetRoot: ".",
            engine: "walker",
            ownFolders: expect.any(Array),
          },
          {
            file: "src/infrastructure/upgrade/version-one-rule-sets/probe-rule-set/mechanisms/audit/PD-1/no-tmp-files.ts",
            ruleSetRoot: "src/infrastructure/upgrade/version-one-rule-sets/probe-rule-set",
            engine: "walker",
            ownFolders: expect.any(Array),
          },
        ]),
        refusals: [],
      },
    });
  });
});
