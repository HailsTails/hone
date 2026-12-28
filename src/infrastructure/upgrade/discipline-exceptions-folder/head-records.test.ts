import { assert, describe, expect, it } from "vitest";

import type { CarriedEntry } from "../../../application/ports/records/written-records.ts";
import { UNMEASURED_EXCEPTION_BASELINE } from "../../../domain/records/upgrade/discipline-exceptions/exception-baseline.ts";
import type { PlacedEntry } from "../../../domain/records/upgrade/discipline-exceptions/exception-entry.ts";
import type { VersionOneWhyChain } from "../../../domain/records/upgrade/discipline-exceptions/version-one-why-chain.ts";
import type {
  HeadRecord,
  HeadRecordsRefusal,
} from "../../../domain/records/upgrade/head-records.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { Result } from "../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import type { Selection } from "../../../domain/settings/upgrade/selection/selection.ts";
import { headRecordsOf } from "./head-records.ts";

const RECORDS_FILE = "discipline-exceptions.json";

const AUDIT = "walker" as const;

const createSelection = (request: { readonly loops: ClauseAddress }): Selection => ({
  selected: [{ address: request.loops, mechanism: AUDIT, exceptions: "allowed" }],
  uncovered: [],
  notAdopted: [],
  notRun: [],
  editions: [],
});

const AUTHORISED_ENTRY = {
  kind: "authorised-location",
  clause: "CD-15#loops",
  file: "src/a.ts",
  reason: "kept",
} as const satisfies PlacedEntry["entry"];

const CARVE_OUT_ENTRY = {
  kind: "file-carve-out",
  clause: "CD-15#loops",
  file: "src/b.ts",
  reason: "legacy loop",
} as const satisfies PlacedEntry["entry"];

const createPlace = (request: { readonly file: RepoPath; readonly index: number }) =>
  ({ layout: "single-file", file: request.file, index: request.index }) as const;

const readHeadRecords = (request: {
  readonly loops: ClauseAddress;
  readonly entries: readonly PlacedEntry[];
}): Result<readonly HeadRecord<CarriedEntry>[], HeadRecordsRefusal> =>
  headRecordsOf({
    entries: request.entries,
    selection: createSelection({ loops: request.loops }),
    fileExceptionWhyChains: "optional",
    baseline: UNMEASURED_EXCEPTION_BASELINE,
  });

describe("headRecordsOf", () => {
  it("pairs an authorised location with the entry as the file holds it", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const records = readHeadRecords({
      loops: loops.value,
      entries: [{ place: at0, entry: AUTHORISED_ENTRY }],
    });

    expect(records).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "authorised-location",
          record: {
            kind: "authorised-location",
            clause: loops.value,
            mechanism: AUDIT,
            file: "src/a.ts",
            reason: "kept",
          },
          entry: {
            kind: "authorised-location",
            clause: "CD-15#loops",
            file: "src/a.ts",
            reason: "kept",
          },
        },
      ],
    });
  });

  it("pairs a file carve-out with the entry as the file holds it, leaving its answer to the oracle", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at1 = createPlace({ file: recordsFile.value, index: 1 });

    const records = readHeadRecords({
      loops: loops.value,
      entries: [{ place: at1, entry: CARVE_OUT_ENTRY }],
    });

    expect(records).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: {
            kind: "file-carve-out",
            clause: loops.value,
            mechanism: AUDIT,
            file: "src/b.ts",
            reason: "legacy loop",
          },
          entry: {
            kind: "file-carve-out",
            clause: "CD-15#loops",
            file: "src/b.ts",
            reason: "legacy loop",
          },
        },
      ],
    });
  });

  it("keeps the records in the order the file lists them", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });

    const records = readHeadRecords({
      loops: loops.value,
      entries: [
        { place: at1, entry: CARVE_OUT_ENTRY },
        { place: at0, entry: AUTHORISED_ENTRY },
      ],
    });

    expect(records).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: {
            kind: "file-carve-out",
            clause: loops.value,
            mechanism: AUDIT,
            file: "src/b.ts",
            reason: "legacy loop",
          },
          entry: {
            kind: "file-carve-out",
            clause: "CD-15#loops",
            file: "src/b.ts",
            reason: "legacy loop",
          },
        },
        {
          kind: "authorised-location",
          record: {
            kind: "authorised-location",
            clause: loops.value,
            mechanism: AUDIT,
            file: "src/a.ts",
            reason: "kept",
          },
          entry: {
            kind: "authorised-location",
            clause: "CD-15#loops",
            file: "src/a.ts",
            reason: "kept",
          },
        },
      ],
    });
  });

  it("pairs a file carve-out that carries a provenance with the whole entry, provenance included", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at1 = createPlace({ file: recordsFile.value, index: 1 });
    const provenance = {
      kind: "inherited-debt",
      source: "the old repository",
      decision: "keep until rewritten",
    } as const;

    const records = readHeadRecords({
      loops: loops.value,
      entries: [
        {
          place: at1,
          entry: {
            kind: "file-carve-out",
            clause: "CD-15#loops",
            file: "src/b.ts",
            reason: "legacy loop",
            provenance,
          },
        },
      ],
    });

    expect(records).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: {
            kind: "file-carve-out",
            clause: loops.value,
            mechanism: AUDIT,
            file: "src/b.ts",
            reason: "legacy loop",
            provenance,
          },
          entry: {
            kind: "file-carve-out",
            clause: "CD-15#loops",
            file: "src/b.ts",
            reason: "legacy loop",
            provenance,
          },
        },
      ],
    });
  });

  it("pairs a clause-wide carve-out with no entry, since version 2 holds none of it", () => {
    const versionOneCausalWhyChain: VersionOneWhyChain = {
      whys: [
        { why: "Why allow loops?", because: "The code is generated.", evidence: "src/client.ts:1" },
        { why: "Why generate it?", because: "It follows the API.", evidence: "schemas/api.json:1" },
        {
          why: "Why follow the API?",
          because: "The generator supports the API.",
          evidence: "tools/build.ts:5",
        },
        {
          why: "Why does the tool support the API?",
          because: "We use its defaults.",
          evidence: "tools/build.ts:9",
        },
        { why: "Why defaults?", because: "No template was set.", evidence: "tools/build.ts:10" },
      ],
      rootCause: "No template was set.",
      rootCheck: "The build uses the default client template at tools/build.ts:10.",
      readback:
        "No template was set, therefore the generator uses defaults, therefore the client follows the API, therefore we allow loops in generated files.",
      owner: "client team",
    };
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const records = readHeadRecords({
      loops: loops.value,
      entries: [
        {
          place: at0,
          entry: {
            kind: "clause-wide-carve-out",
            clause: "CD-15#loops",
            reason: "generated",
            whyChain: versionOneCausalWhyChain,
          },
        },
      ],
    });

    expect(records).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "clause-wide-carve-out",
          record: {
            kind: "clause-wide-carve-out",
            clause: loops.value,
            mechanism: AUDIT,
            reason: "generated",
            whyChain: versionOneCausalWhyChain,
          },
        },
      ],
    });
  });

  it("refuses every invalid record of the file, naming where each sits", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });
    const at2 = createPlace({ file: recordsFile.value, index: 2 });

    const records = readHeadRecords({
      loops: loops.value,
      entries: [
        { place: at0, entry: AUTHORISED_ENTRY },
        { place: at1, entry: { ...AUTHORISED_ENTRY, reason: "kept again" } },
        { place: at2, entry: { ...AUTHORISED_ENTRY, clause: "CD-16#unselected" } },
      ],
    });

    expect(records).toEqual({
      outcome: "failed",
      error: {
        kind: "invalid-records",
        invalid: [
          { place: at1, problem: { kind: "duplicate", of: at0 } },
          {
            place: at2,
            problem: {
              kind: "clause-not-selected",
              clause: {
                ruleSet: TOOL_RULE_SET,
                discipline: "CD-16",
                clause: "unselected",
              },
            },
          },
        ],
      },
    });
  });

  it("refuses an entry whose clause the selection does not run", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const records = readHeadRecords({
      loops: loops.value,
      entries: [{ place: at0, entry: { ...AUTHORISED_ENTRY, clause: "CD-16#unselected" } }],
    });

    expect(records).toEqual({
      outcome: "failed",
      error: {
        kind: "invalid-records",
        invalid: [
          {
            place: at0,
            problem: {
              kind: "clause-not-selected",
              clause: {
                ruleSet: TOOL_RULE_SET,
                discipline: "CD-16",
                clause: "unselected",
              },
            },
          },
        ],
      },
    });
  });

  it("refuses an entry that is not a JSON value rather than dropping its record, however many valid entries follow", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const records = readHeadRecords({
      loops: loops.value,
      entries: [
        {
          place: at0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-15#loops",
            file: "src/b.ts",
            provenance: undefined,
          },
        },
        { place: at0, entry: AUTHORISED_ENTRY },
      ],
    });

    expect(records).toEqual({
      outcome: "failed",
      error: { kind: "entry-not-json", place: at0 },
    });
  });
});
