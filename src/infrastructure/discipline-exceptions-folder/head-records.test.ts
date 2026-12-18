import { assert, describe, expect, it } from "vitest";

import { UNMEASURED_EXCEPTION_BASELINE } from "../../domain/records/discipline-exceptions/exception-baseline.ts";
import type { PlacedEntry } from "../../domain/records/discipline-exceptions/exception-entry.ts";
import type { VersionOneWhyChain } from "../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import type { HeadRecord, HeadRecordsRefusal } from "../../domain/records/upgrade/head-records.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { Result } from "../../domain/result.ts";
import type { ClauseAddress } from "../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../domain/rule-set/create-clause-address.ts";
import type { Selection } from "../../domain/settings/selection/selection.ts";
import { headRecordsOf } from "./head-records.ts";

const VERSION_ONE_CAUSAL_WHY_CHAIN: VersionOneWhyChain = {
  whys: [
    {
      why: "Why does the audit refuse tracker ids in carve-out names?",
      because:
        "The audit's name matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
      evidence: "tools/audit/name-matcher.ts:14",
    },
    {
      why: "Why does the name matcher accept only lowercase slugs?",
      because:
        "It was copied from the branch-name validator, which lowercases because git refs fold case on Windows.",
      evidence: "tools/git/branch-name.ts:8",
    },
    {
      why: "Why was the matcher copied from the branch-name validator?",
      because:
        "No shared slug type existed when the audit landed, so each tool wrote its own pattern.",
      evidence: "PR #212, merged 2026-07-02",
    },
    {
      why: "Why did no shared slug type exist when the audit landed?",
      because:
        "The values package that now holds RepoPath was split out two months after the audit.",
      evidence: "packages/values/package.json:3",
    },
    {
      why: "Why was the values package split out after the audit?",
      because:
        "The split waited on the monorepo move, which left older tools on their own patterns.",
      evidence: "docs/decisions/0007-monorepo.md:21",
    },
  ],
  rootCause:
    "Older tools still carry patterns written before the monorepo move gave them shared value types.",
  rootCheck:
    "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
  readback:
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
  owner: "capture 01a0b421",
};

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
}): Result<readonly HeadRecord[], HeadRecordsRefusal> =>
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
            whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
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
            whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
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
