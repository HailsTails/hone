import { assert, describe, expect, it } from "vitest";

import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { createEdition } from "../../rule-set/create-edition.ts";
import type { CheckBinding } from "../../runner/check-binding.ts";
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
    const readRow = createRepoPath("src/rows/read-row.ts");
    assert(readRow.outcome === "ok");
    const locationsFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(locationsFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const binding: CheckBinding = {
      ...CAST_BINDING,
      edition: firstEdition.value,
      findingSpecificsFrom: { "target-type": secondEdition.value },
    };
    const placed = createRowLocation({
      readRow: readRow.value,
      locationsFile: locationsFile.value,
    });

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
    const readRow = createRepoPath("src/rows/read-row.ts");
    assert(readRow.outcome === "ok");
    const locationsFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(locationsFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...CAST_BINDING, edition: firstEdition.value };
    const placed = createRowLocation({
      readRow: readRow.value,
      locationsFile: locationsFile.value,
    });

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
    const readRow = createRepoPath("src/rows/read-row.ts");
    assert(readRow.outcome === "ok");
    const locationsFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(locationsFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    const otherBinding: CheckBinding = {
      ...CAST_BINDING,
      address: "claimed-type#cast-to-any",
      edition: firstEdition.value,
      findingSpecificsFrom: { "target-type": thirdEdition.value },
    };
    const castBinding: CheckBinding = {
      ...CAST_BINDING,
      edition: firstEdition.value,
      findingSpecificsFrom: { "target-type": secondEdition.value },
    };
    const placed = createRowLocation({
      readRow: readRow.value,
      locationsFile: locationsFile.value,
    });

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
