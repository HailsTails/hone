import { describe, expect, it } from "vitest";

import { mapImportsToPieceFindings } from "../../../content-files/import-boundaries/piece-import-rules.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { mapFileToVersionOnePieceLocations } from "../version-one-piece-location.ts";

describe("FR-8 piece imports over a probe rule set piece", () => {
  it("finds the probe rule set's PD-1 audit piece among the pieces it checks", () => {
    const outcome = mapImportsToPieceFindings({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot: ".",
      ruleSets: [
        {
          root: "./src/infrastructure/upgrade/version-one-rule-sets/probe-rule-set",
          mapFileToLocations: mapFileToVersionOnePieceLocations,
        },
      ],
      files: [
        {
          file: "./src/infrastructure/upgrade/version-one-rule-sets/probe-rule-set/mechanisms/audit/PD-1/no-tmp-files.ts",
          imports: [
            {
              form: "import-from",
              binding: "type-only",
              position: 0,
              specifier: {
                site: "literal",
                text: "../../../../../../engines/walker/runner/pieces/walker-piece.ts",
                start: 1,
                end: 2,
                line: 1,
              },
            },
          ],
        },
      ],
      typePackageTexts: {
        "./src/infrastructure/engines/walker/runner/piece-type-packages.json": '["typescript"]',
      },
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        pieces: [
          {
            file: "./src/infrastructure/upgrade/version-one-rule-sets/probe-rule-set/mechanisms/audit/PD-1/no-tmp-files.ts",
            ruleSetRoot: "./src/infrastructure/upgrade/version-one-rule-sets/probe-rule-set",
            engine: "walker",
            ownFolders: [
              [
                "./src/infrastructure/upgrade/version-one-rule-sets/probe-rule-set",
                "mechanisms",
                "audit",
                "PD-1",
              ],
              [
                "./src/infrastructure/upgrade/version-one-rule-sets/probe-rule-set",
                "rules",
                "PD-1",
              ],
            ],
          },
        ],
        refusals: [],
      },
    });
  });
});
