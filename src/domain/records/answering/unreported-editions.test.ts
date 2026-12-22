import { assert, describe, expect, it } from "vitest";

import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { createEdition } from "../../rule-set/create-edition.ts";
import type { CheckBinding } from "../../runner/check-binding.ts";
import { everyOk } from "../../settings/every-ok.ts";
import type { PlacedRecord } from "../hone-records/hone-record.ts";
import { mapUnreportedToEditioned } from "./unreported-editions.ts";

const CAST_BINDING = {
  address: "claimed-type#unlisted-cast-site",
  ruleSet: TOOL_RULE_SET,
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/unlisted-cast-site",
  settings: {},
  settingValues: {},
} as const;

const createRowLocation = (request: {
  readonly readRow: RepoPath;
  readonly locationsFile: RepoPath;
}): PlacedRecord => ({
  place: { file: request.locationsFile, index: 0 },
  record: {
    kind: "authorised-location",
    symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
    reach: { reaches: "unknown-check", check: "unlisted-cast-site" },
    file: request.readRow,
    holding: {
      binding: { "target-type": "RowShape" },
      held: "carried",
      entry: {},
      lacks: [],
      standing: { judgement: "established" },
    },
  },
});

describe("mapUnreportedToEditioned", () => {
  it("names the edition the check's binding reports the specific from", () => {
    const paths = everyOk({
      entries: [
        "src/rows/read-row.ts",
        "hone-records/authorised-locations/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [readRow, locationsFile] = paths.value;
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [firstEdition, secondEdition] = editions.value;
    const binding: CheckBinding = {
      ...CAST_BINDING,
      edition: firstEdition,
      findingSpecificsFrom: { "target-type": secondEdition },
    };
    const placed = createRowLocation({ readRow, locationsFile });

    const editioned = mapUnreportedToEditioned({
      unreported: {
        placed,
        unreported: [{ specific: "target-type", check: "claimed-type#unlisted-cast-site" }],
      },
      bindings: [binding],
    });

    expect(editioned).toEqual({
      placed,
      unreported: [
        { specific: "target-type", check: "claimed-type#unlisted-cast-site", from: "2" },
      ],
    });
  });

  it("names no edition for a check whose binding declares none, or that no binding selects", () => {
    const paths = everyOk({
      entries: [
        "src/rows/read-row.ts",
        "hone-records/authorised-locations/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [readRow, locationsFile] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...CAST_BINDING, edition: firstEdition.value };
    const placed = createRowLocation({ readRow, locationsFile });

    const editioned = mapUnreportedToEditioned({
      unreported: {
        placed,
        unreported: [
          { specific: "target-type", check: "claimed-type#unlisted-cast-site" },
          { specific: "target-type", check: "claimed-type#cast-to-any" },
        ],
      },
      bindings: [binding],
    });

    expect(editioned).toEqual({
      placed,
      unreported: [
        { specific: "target-type", check: "claimed-type#unlisted-cast-site" },
        { specific: "target-type", check: "claimed-type#cast-to-any" },
      ],
    });
  });

  it("names the edition from the binding of the check that left the specific unreported, not another check's", () => {
    const paths = everyOk({
      entries: [
        "src/rows/read-row.ts",
        "hone-records/authorised-locations/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [readRow, locationsFile] = paths.value;
    const editions = everyOk({ entries: ["1", "2", "3"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [firstEdition, secondEdition, thirdEdition] = editions.value;
    const otherBinding: CheckBinding = {
      ...CAST_BINDING,
      address: "claimed-type#cast-to-any",
      edition: firstEdition,
      findingSpecificsFrom: { "target-type": thirdEdition },
    };
    const castBinding: CheckBinding = {
      ...CAST_BINDING,
      edition: firstEdition,
      findingSpecificsFrom: { "target-type": secondEdition },
    };
    const placed = createRowLocation({ readRow, locationsFile });

    const editioned = mapUnreportedToEditioned({
      unreported: {
        placed,
        unreported: [{ specific: "target-type", check: "claimed-type#unlisted-cast-site" }],
      },
      bindings: [otherBinding, castBinding],
    });

    expect(editioned).toEqual({
      placed,
      unreported: [
        { specific: "target-type", check: "claimed-type#unlisted-cast-site", from: "2" },
      ],
    });
  });
});
