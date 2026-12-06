import { assert, describe, expect, it } from "vitest";

import type { RecordsAtBase } from "../../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createCarriedStanding } from "./carried-standing.ts";

const FILE = "hone-records/authorised-locations/claimed-type.json";

const CARRIED = {
  kind: "authorised-location",
  clause: "CD-2#cast-expressions",
  file: "src/a.ts",
  reason: "Kept.",
};

const ENTRY = { answers: "claimed-type", file: "src/a.ts", carried: CARRIED };

const CLAIMED_TYPE_JSON = "hone-records/debt/claimed-type.json";

const LOOP_KEYWORD_JSON = "hone-records/debt/loop-keyword.json";

const REBINDING_JSON = "hone-records/debt/rebinding.json";

describe("createCarriedStanding", () => {
  it("leaves a carried record unjudged for its base when the base revision is not measured", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const base: RecordsAtBase = { measured: "no", base: { state: "not-given" } };

    const standing = createCarriedStanding({
      base,
      file: filePath.value,
      entry: ENTRY,
      carried: CARRIED,
    });

    expect(standing).toEqual({
      outcome: "ok",
      value: { judgement: "unjudged", cause: "base-not-measured" },
    });
  });

  it("establishes a carried record the same file at the base revision holds word for word, whatever its keys' order", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const base: RecordsAtBase = {
      measured: "yes",
      documents: [
        {
          file: filePath.value,
          document: {
            version: 2,
            records: [{ carried: CARRIED, file: "src/a.ts", answers: "claimed-type" }],
          },
        },
      ],
      unmapped: [],
    };

    const standing = createCarriedStanding({
      base,
      file: filePath.value,
      entry: ENTRY,
      carried: CARRIED,
    });

    expect(standing).toEqual({ outcome: "ok", value: { judgement: "established" } });
  });

  it("refuses a carried record that only another file at the base revision holds", () => {
    const paths = everyOk({ entries: [CLAIMED_TYPE_JSON, FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [claimedTypeJson, filePath] = paths.value;

    const base: RecordsAtBase = {
      measured: "yes",
      documents: [
        {
          file: claimedTypeJson,
          document: { version: 2, records: [ENTRY] },
        },
      ],
      unmapped: [],
    };

    const standing = createCarriedStanding({
      base,
      file: filePath,
      entry: ENTRY,
      carried: CARRIED,
    });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });

  it("refuses a carried record when the base revision's file is not a records document", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const base: RecordsAtBase = {
      measured: "yes",
      documents: [{ file: filePath.value, document: { records: [ENTRY] } }],
      unmapped: [],
    };

    const standing = createCarriedStanding({
      base,
      file: filePath.value,
      entry: ENTRY,
      carried: CARRIED,
    });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });

  it("leaves a carried record unjudged for its base when its whole entry is one the base could not map and base holds nothing in its file", () => {
    const paths = everyOk({ entries: [CLAIMED_TYPE_JSON, FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [claimedTypeJson, filePath] = paths.value;

    const base: RecordsAtBase = {
      measured: "yes",
      documents: [
        {
          file: claimedTypeJson,
          document: { version: 2, records: [] },
        },
      ],
      unmapped: [{ ...CARRIED }],
    };

    const standing = createCarriedStanding({
      base,
      file: filePath,
      entry: ENTRY,
      carried: CARRIED,
    });

    expect(standing).toEqual({
      outcome: "ok",
      value: { judgement: "unjudged", cause: "base-entry-unmapped" },
    });
  });

  it("refuses a carried record whose entry differs in any field from the one the base could not map", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const base: RecordsAtBase = {
      measured: "yes",
      documents: [],
      unmapped: [{ ...CARRIED, reason: "Kept at base." }],
    };

    const standing = createCarriedStanding({
      base,
      file: filePath.value,
      entry: ENTRY,
      carried: CARRIED,
    });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });

  it("refuses a carried record matching an unmapped entry when base holds a document in the record's own file", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const base: RecordsAtBase = {
      measured: "yes",
      documents: [{ file: filePath.value, document: { version: 2, records: [] } }],
      unmapped: [CARRIED],
    };

    const standing = createCarriedStanding({
      base,
      file: filePath.value,
      entry: ENTRY,
      carried: CARRIED,
    });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });

  it("establishes a carve-out's debt carried at one check of its clause, since base holds its debt at every check of the clause", () => {
    const paths = everyOk({
      entries: [LOOP_KEYWORD_JSON, REBINDING_JSON] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [loopDebt, rebindingJson] = paths.value;

    const carveOut = {
      kind: "file-carve-out",
      clause: "CD-27#test-body-logic",
      file: "src/a.test.ts",
      reason: "legacy",
    };
    const base: RecordsAtBase = {
      measured: "yes",
      documents: [
        {
          file: loopDebt,
          document: {
            version: 2,
            records: [
              { answers: "loop-keyword#test-body", file: "src/a.test.ts", carried: carveOut },
            ],
          },
        },
        {
          file: rebindingJson,
          document: {
            version: 2,
            records: [{ answers: "rebinding#test-body", file: "src/a.test.ts", carried: carveOut }],
          },
        },
      ],
      unmapped: [],
    };

    const standing = createCarriedStanding({
      base,
      file: loopDebt,
      entry: { answers: "loop-keyword#test-body", file: "src/a.test.ts", carried: carveOut },
      carried: carveOut,
    });

    expect(standing).toEqual({ outcome: "ok", value: { judgement: "established" } });
  });
});
