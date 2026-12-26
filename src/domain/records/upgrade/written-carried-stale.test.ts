import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import type { StaleRecord } from "../answering/answering.ts";
import type { PlacedRecord } from "../hone-records/hone-record.ts";
import { mapStaleRecordsToWrittenCarried } from "./written-carried-stale.ts";

describe("mapStaleRecordsToWrittenCarried", () => {
  it("keeps every stale carried location on one check and file, whatever party it is for", () => {
    const written = createRepoPath("hone-records/authorised-locations/third-party-import.json");
    assert(written.outcome === "ok");
    const idsFile = createRepoPath("src/ids.ts");
    assert(idsFile.outcome === "ok");

    const winston: PlacedRecord = {
      place: { file: written.value, index: 1 },
      record: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "third-party-import" },
        reach: {
          reaches: "one-check",
          check: {
            symptom: { ruleSet: "hone", name: "third-party-import" },
            name: "import-boundaries",
          },
        },
        file: idsFile.value,
        holding: {
          held: "carried",
          entry: {},
          lacks: ["case"],
          standing: { judgement: "established" },
          binding: { "outside-party": { kind: "package", dependency: "winston" } },
        },
      },
    };
    const nodeScheme: PlacedRecord = {
      place: { file: written.value, index: 2 },
      record: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "third-party-import" },
        reach: {
          reaches: "one-check",
          check: {
            symptom: { ruleSet: "hone", name: "third-party-import" },
            name: "import-boundaries",
          },
        },
        file: idsFile.value,
        holding: {
          held: "carried",
          entry: {},
          lacks: ["case"],
          standing: { judgement: "established" },
          binding: { "outside-party": { kind: "scheme", scheme: "node" } },
        },
      },
    };
    const stale: readonly StaleRecord[] = [
      { placed: winston, reason: "credited-nothing" },
      { placed: nodeScheme, reason: "credited-nothing" },
    ];

    const carried = mapStaleRecordsToWrittenCarried({ stale, written: [written.value] });

    expect(carried).toEqual([winston, nodeScheme]);
  });

  it("keeps carried debt whatever its stale reason, and leaves stated records", () => {
    const written = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(written.outcome === "ok");
    const goneFile = createRepoPath("src/gone.ts");
    assert(goneFile.outcome === "ok");
    const bFile = createRepoPath("src/b.ts");
    assert(bFile.outcome === "ok");
    const carriedDebt: PlacedRecord = {
      place: { file: written.value, index: 0 },
      record: {
        kind: "debt",
        symptom: { ruleSet: "hone", name: "loop-keyword" },
        reach: { reaches: "whole-symptom" },
        file: goneFile.value,
        holding: {
          held: "carried",
          entry: {},
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    };
    const statedDebt: PlacedRecord = {
      place: { file: written.value, index: 1 },
      record: {
        kind: "debt",
        symptom: { ruleSet: "hone", name: "loop-keyword" },
        reach: { reaches: "whole-symptom" },
        file: bFile.value,
        holding: { held: "stated" },
      },
    };
    const dependency: PlacedRecord = {
      place: { file: written.value, index: 2 },
      record: {
        kind: "dependency-record",
        dependency: "lodash",
        nativeWay: "Array methods",
        whyNotEnough: "it is",
      },
    };
    const stale: readonly StaleRecord[] = [
      { placed: carriedDebt, reason: "file-gone" },
      { placed: statedDebt, reason: "file-excluded" },
      { placed: dependency, reason: "credited-nothing" },
    ];

    const carried = mapStaleRecordsToWrittenCarried({ stale, written: [written.value] });

    expect(carried).toEqual([carriedDebt]);
  });

  it("leaves carried records in files the upgrade did not write", () => {
    const written = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(written.outcome === "ok");
    const rebindingFile = createRepoPath("hone-records/debt/rebinding.json");
    assert(rebindingFile.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const carriedElsewhere: PlacedRecord = {
      place: { file: rebindingFile.value, index: 0 },
      record: {
        kind: "debt",
        symptom: { ruleSet: "hone", name: "rebinding" },
        reach: { reaches: "whole-symptom" },
        file: aFile.value,
        holding: {
          held: "carried",
          entry: {},
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    };
    const stale: readonly StaleRecord[] = [
      { placed: carriedElsewhere, reason: "credited-nothing" },
    ];

    const carried = mapStaleRecordsToWrittenCarried({ stale, written: [written.value] });

    expect(carried).toEqual([]);
  });

  it("takes no miscounted debt, which recounting keeps rather than removes", () => {
    const written = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(written.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const stale: readonly StaleRecord[] = [
      {
        reason: "miscounted",
        measured: "every-check",
        place: { file: written.value, index: 0 },
        debt: {
          kind: "debt",
          symptom: { ruleSet: "hone", name: "loop-keyword" },
          reach: { reaches: "whole-symptom" },
          file: aFile.value,
          findings: 2,
          holding: { held: "stated" },
        },
        recorded: 2,
        answered: 1,
      },
    ];

    const carried = mapStaleRecordsToWrittenCarried({ stale, written: [written.value] });

    expect(carried).toEqual([]);
  });
});
