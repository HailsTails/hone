import { describe, expect, it } from "vitest";

import { createPathPort } from "../../../node/path-port.ts";
import { pieceImportFindings } from "../../import-boundaries/piece-import-rules.ts";

const PROBE_ROOT = "./src/infrastructure/content-files/rule-sets/probe-rule-set";
const PROBE_PIECE = `${PROBE_ROOT}/mechanisms/audit/PD-1/no-tmp-files.ts`;
const WALKER_TYPE_PACKAGES = "./src/infrastructure/engines/walker/runner/piece-type-packages.json";

describe("FR-8 piece imports over a probe rule set piece", () => {
  it("finds the probe rule set's PD-1 audit piece among the pieces it checks", () => {
    const outcome = pieceImportFindings({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot: ".",
      ruleSetRoots: [PROBE_ROOT],
      sources: {
        [PROBE_PIECE]: `import type { WalkerPiece } from "../../../../../../engines/walker/runner/pieces/walker-piece.ts";`,
      },
      typePackageTexts: { [WALKER_TYPE_PACKAGES]: '["typescript"]' },
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        pieces: [
          {
            file: PROBE_PIECE,
            ruleSetRoot: PROBE_ROOT,
            mechanism: "walker",
            discipline: "PD-1",
          },
        ],
        refusals: [],
      },
    });
  });
});
