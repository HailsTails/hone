import { assert, describe, expect, it } from "vitest";

import {
  authorisationStandingOf,
  type ExceptionBaseline,
  UNMEASURED_EXCEPTION_BASELINE,
} from "../../../domain/records/upgrade/discipline-exceptions/exception-baseline.ts";
import {
  legacyChainsIn,
  type PlacedEntry,
  recordImportOf,
  type StructuralExceptionEntry,
} from "../../../domain/records/upgrade/discipline-exceptions/exception-entry.ts";
import type { ExceptionRecord } from "../../../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import type {
  LegacyWhyChain,
  VersionOneWhyChain,
} from "../../../domain/records/upgrade/discipline-exceptions/version-one-why-chain.ts";
import type { RenamedPaths } from "../../../domain/repository/renamed-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { createClauseId } from "../../../domain/rule-set/upgrade/create-clause-id.ts";
import { createDisciplineId } from "../../../domain/rule-set/upgrade/create-discipline-id.ts";
import type { Selection } from "../../../domain/settings/upgrade/selection/selection.ts";
import {
  mapDocumentToExceptionEntries,
  mapTextToExceptionEntries,
  parseExceptionEntries,
  mapEntriesToSingleFilePlaces,
} from "./exception-records.ts";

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

const LEGACY_WHY = {
  why: "why is the exception taken",
  because: "the matcher cannot express the tracker id",
  evidence: "tools/why-chain-check.ts:9",
};

const LEGACY_WHY_CHAIN: LegacyWhyChain = {
  whys: [LEGACY_WHY, LEGACY_WHY, LEGACY_WHY, LEGACY_WHY, LEGACY_WHY],
  rootCause: "the audit's matcher predates the tracker id format",
  owner: "capture 01a0b421",
};

const MOVED_LEGACY = "src/moved/legacy.ts";

const LEGACY_AT_BASE = "src/legacy.ts";

const MOVED_PROOF = "tools/install-proof.ts";

const PROOF_AT_BASE = "scripts/install-proof.ts";

const RECORDS_FILE = "discipline-exceptions.json";

const createSelection = (request: {
  readonly classSyntax: ClauseAddress;
  readonly noTmpFiles: ClauseAddress;
}): Selection => ({
  selected: [
    { address: request.classSyntax, mechanism: "walker", exceptions: "allowed" },
    { address: request.noTmpFiles, mechanism: "eslint", exceptions: "allowed" },
  ],
  uncovered: [],
  notAdopted: [],
  notRun: [],
  editions: [],
});

const [FIRST_WHY, SECOND_WHY] = VERSION_ONE_CAUSAL_WHY_CHAIN.whys;

const SHORT_CHAIN = { ...VERSION_ONE_CAUSAL_WHY_CHAIN, whys: [FIRST_WHY, SECOND_WHY] };

const CLASS_SYNTAX = { ruleSet: "hone", discipline: "CD-14", clause: "class-syntax" };

const LOCATION = {
  kind: "authorised-location",
  provenance: {
    kind: "existing-authorisation",
    source:
      "fictional unit fixture exception-records.test.ts#LOCATION; not historical authorisation",
  },
  clause: "CD-14#class-syntax",
  file: "src/factory.ts",
  reason: "the wrapping factory for the library",
} as const;

const FILE_CARVE_OUT = {
  kind: "file-carve-out",
  clause: "CD-14#class-syntax",
  file: "src/legacy.ts",
  reason: "legacy class awaiting paydown",
  whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
} as const;

const CLAUSE_WIDE = {
  kind: "clause-wide-carve-out",
  clause: "team/TM-1#no-tmp-files",
  reason: "the whole clause is held",
  whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
} as const;

const createPlace = (request: { readonly file: RepoPath; readonly index: number }) =>
  ({ layout: "single-file", file: request.file, index: request.index }) as const;

const FICTIONAL_LOCATION_INPUT = {
  kind: "authorised-location",
  clause: "CD-14#class-syntax",
  file: "src/factory.ts",
  reason: "fictional authorisation evidence input",
} as const;

const FICTIONAL_AUTHORISATION_PROVENANCE = {
  kind: "existing-authorisation",
  source: "fictional unit input exception-records.test.ts; not historical authorisation",
  decision: "fictional fixture assertion; grants no permission",
} as const;

const FICTIONAL_DEBT_PROVENANCE = {
  kind: "inherited-debt",
  source: "fictional unit input exception-records.test.ts; not historical debt",
  decision: "fictional initial baseline assertion; not a live debt decision",
} as const;

const LEGACY_CHAIN_LOCATION = { ...FICTIONAL_LOCATION_INPUT, whyChain: LEGACY_WHY_CHAIN } as const;

const CAUSAL_CHAIN_LOCATION = {
  ...FICTIONAL_LOCATION_INPUT,
  whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
} as const;

const LEGACY_LOCATION_UNCHANGED_AT_BASE: ExceptionBaseline = {
  measured: "yes",
  entriesAtBase: [LEGACY_CHAIN_LOCATION],
  sourceTextsAtBase: new Map(),
  basePathOfRenamed: new Map(),
};

describe("authorisationStandingOf, from the same judgement that accepted the record", () => {
  it.each([
    {
      name: "a legacy chain accepted while the base went unread",
      entry: LEGACY_CHAIN_LOCATION,
      baseline: UNMEASURED_EXCEPTION_BASELINE,
      standing: "provisional",
    },
    {
      name: "an imported location accepted while the base went unread",
      entry: LOCATION,
      baseline: UNMEASURED_EXCEPTION_BASELINE,
      standing: "provisional",
    },
    {
      name: "a legacy chain the base holds unchanged",
      entry: LEGACY_CHAIN_LOCATION,
      baseline: LEGACY_LOCATION_UNCHANGED_AT_BASE,
      standing: "established",
    },
    {
      name: "a causal chain, judged in full while the base went unread",
      entry: CAUSAL_CHAIN_LOCATION,
      baseline: UNMEASURED_EXCEPTION_BASELINE,
      standing: "established",
    },
    {
      name: "a reason alone, judged in full while the base went unread",
      entry: FICTIONAL_LOCATION_INPUT,
      baseline: UNMEASURED_EXCEPTION_BASELINE,
      standing: "established",
    },
  ] as const)("is $standing for $name", ({ entry, baseline, standing }) => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "optional",
      baseline,
    });
    const [record] = reading.records;
    assert.isDefined(record, "the parse accepts the record");

    const recordStanding = authorisationStandingOf({ record, baseline });

    expect({ invalid: reading.invalid, standing: recordStanding }).toEqual({
      invalid: [],
      standing,
    });
  });
});

describe("parseExceptionEntries records", () => {
  it("parses an authorised location with the mechanism copied from the selection", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: LOCATION }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "authorised-location",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/factory.ts",
          reason: LOCATION.reason,
          provenance: LOCATION.provenance,
        },
      ],
      invalid: [],
    });
  });

  it("parses a file carve-out with its why-chain", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: FILE_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "file-carve-out",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/legacy.ts",
          reason: FILE_CARVE_OUT.reason,
          whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        },
      ],
      invalid: [],
    });
  });

  it("parses a clause-wide carve-out in a named rule set with that clause's mechanism", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: CLAUSE_WIDE }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "clause-wide-carve-out",
          clause: { ruleSet: { name: "team" }, discipline: "TM-1", clause: "no-tmp-files" },
          mechanism: "eslint",
          reason: CLAUSE_WIDE.reason,
          whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        },
      ],
      invalid: [],
    });
  });

  it("keeps two entries of different kinds for the same clause and file as two records", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });
    const carveOut = { ...FILE_CARVE_OUT, file: "src/factory.ts" };

    const reading = parseExceptionEntries({
      entries: [
        { place: at0, entry: LOCATION },
        { place: at1, entry: carveOut },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    }).invalid;

    expect(reading).toEqual([]);
  });

  it("keeps two entries of the same kind and clause for different files as two records", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });
    const other = { ...LOCATION, file: "src/other-factory.ts" };

    const reading = parseExceptionEntries({
      entries: [
        { place: at0, entry: LOCATION },
        { place: at1, entry: other },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    }).records;

    expect(reading).toHaveLength(2);
  });
});

describe("parseExceptionEntries invalid records", () => {
  it("is clause-unparseable for a clause that is not a clause address", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: { ...LOCATION, clause: "CD-14 class-syntax" } }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "clause-unparseable", clause: "CD-14 class-syntax" },
        },
      ],
    });
  });

  it("is clause-not-selected for a clause the selection does not hold", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: { ...LOCATION, clause: "CD-14#abstract-syntax" } }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "clause-not-selected",
            clause: { ruleSet: "hone", discipline: "CD-14", clause: "abstract-syntax" },
          },
        },
      ],
    });
  });

  it("is clause-not-run for a clause the selection adopts with its mechanism not run", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const cd14 = createDisciplineId("CD-14");
    assert(cd14.outcome === "ok");
    const abstractSyntax = createClauseId("abstract-syntax");
    assert(abstractSyntax.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: { ...LOCATION, clause: "CD-14#abstract-syntax" } }],
      selection: {
        ...createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
        notRun: [
          {
            ruleSet: TOOL_RULE_SET,
            discipline: cd14.value,
            clause: abstractSyntax.value,
          },
        ],
      },
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "clause-not-run",
            clause: { ruleSet: "hone", discipline: "CD-14", clause: "abstract-syntax" },
          },
        },
      ],
    });
  });

  it("is clause-not-adopted for a clause the selection declares not adopted", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const cd14 = createDisciplineId("CD-14");
    assert(cd14.outcome === "ok");
    const abstractSyntax = createClauseId("abstract-syntax");
    assert(abstractSyntax.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: { ...LOCATION, clause: "CD-14#abstract-syntax" } }],
      selection: {
        ...createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
        notAdopted: [
          {
            ruleSet: TOOL_RULE_SET,
            discipline: cd14.value,
            clause: abstractSyntax.value,
          },
        ],
      },
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "clause-not-adopted",
            clause: { ruleSet: "hone", discipline: "CD-14", clause: "abstract-syntax" },
          },
        },
      ],
    });
  });

  it("is file-not-repo-path for a file that is not a RepoPath", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: { ...LOCATION, file: "../factory.ts" } }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "file-not-repo-path", file: "../factory.ts" },
        },
      ],
    });
  });

  it("is why-chain-refused for a file carve-out whose chain is refused", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: { ...FILE_CARVE_OUT, whyChain: SHORT_CHAIN } }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "why-chain-refused",
            judged: "as-stated",
            faults: [{ kind: "whys-not-five" }],
          },
        },
      ],
    });
  });

  it("is why-chain-refused for a clause-wide carve-out whose chain is refused", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: { ...CLAUSE_WIDE, whyChain: "because" } }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "why-chain-refused",
            judged: "as-stated",
            faults: [
              {
                kind: "field-refused",
                path: ["whyChain"],
                refusal: { kind: "wrong-type", type: "object" },
              },
            ],
          },
        },
      ],
    });
  });

  it("is a duplicate of the earlier valid entry with the same kind, clause and file", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });

    const reading = parseExceptionEntries({
      entries: [
        { place: at0, entry: LOCATION },
        { place: at1, entry: { ...LOCATION, reason: "said again" } },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "authorised-location",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/factory.ts",
          reason: LOCATION.reason,
          provenance: LOCATION.provenance,
        },
      ],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 1 },
          problem: {
            kind: "duplicate",
            of: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          },
        },
      ],
    });
  });

  it("is a duplicate of an earlier bare entry when written with the hone prefix", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });

    const reading = parseExceptionEntries({
      entries: [
        { place: at0, entry: LOCATION },
        { place: at1, entry: { ...LOCATION, clause: "hone/CD-14#class-syntax" } },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    }).invalid;

    expect(reading).toEqual([
      {
        place: { layout: "single-file", file: "discipline-exceptions.json", index: 1 },
        problem: {
          kind: "duplicate",
          of: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
        },
      },
    ]);
  });

  it("is a record for the bare clause when written with the hone prefix", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: { ...LOCATION, clause: "hone/CD-14#class-syntax" } }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    }).records;

    expect(reading).toEqual([
      {
        kind: "authorised-location",
        clause: CLASS_SYNTAX,
        mechanism: "walker",
        file: "src/factory.ts",
        reason: LOCATION.reason,
        provenance: LOCATION.provenance,
      },
    ]);
  });

  it("is a duplicate of an earlier clause-wide carve-out for the same clause", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });

    const reading = parseExceptionEntries({
      entries: [
        { place: at0, entry: CLAUSE_WIDE },
        { place: at1, entry: CLAUSE_WIDE },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    }).invalid;

    expect(reading).toEqual([
      {
        place: { layout: "single-file", file: "discipline-exceptions.json", index: 1 },
        problem: {
          kind: "duplicate",
          of: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
        },
      },
    ]);
  });

  it("is not a duplicate of an earlier entry that was itself invalid", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });

    const reading = parseExceptionEntries({
      entries: [
        { place: at0, entry: { ...FILE_CARVE_OUT, whyChain: SHORT_CHAIN } },
        { place: at1, entry: FILE_CARVE_OUT },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "file-carve-out",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/legacy.ts",
          reason: FILE_CARVE_OUT.reason,
          whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        },
      ],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "why-chain-refused",
            judged: "as-stated",
            faults: [{ kind: "whys-not-five" }],
          },
        },
      ],
    });
  });

  it("gives each invalid entry its position in the entries", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });
    const at2 = createPlace({ file: recordsFile.value, index: 2 });

    const reading = parseExceptionEntries({
      entries: [
        { place: at0, entry: LOCATION },
        { place: at1, entry: FILE_CARVE_OUT },
        { place: at2, entry: { ...LOCATION, file: "/abs/factory.ts" } },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    }).invalid;

    expect(reading).toEqual([
      {
        place: { layout: "single-file", file: "discipline-exceptions.json", index: 2 },
        problem: { kind: "file-not-repo-path", file: "/abs/factory.ts" },
      },
    ]);
  });
});

describe("canonical exception evidence", () => {
  it.each([
    {
      name: "an authorisation with only a why chain",
      entry: { ...FICTIONAL_LOCATION_INPUT, whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN },
      file: FICTIONAL_LOCATION_INPUT.file,
      createRecord: (clause: ClauseAddress, recordPath: RepoPath) => ({
        kind: "authorised-location",
        clause: clause,
        mechanism: "walker",
        file: recordPath,
        reason: FICTIONAL_LOCATION_INPUT.reason,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
      }),
    },
    {
      name: "an authorisation with only provenance",
      entry: {
        ...FICTIONAL_LOCATION_INPUT,
        provenance: {
          kind: "existing-authorisation",
          source: FICTIONAL_AUTHORISATION_PROVENANCE.source,
        },
      },
      file: FICTIONAL_LOCATION_INPUT.file,
      createRecord: (clause: ClauseAddress, recordPath: RepoPath) => ({
        kind: "authorised-location",
        clause: clause,
        mechanism: "walker",
        file: recordPath,
        reason: FICTIONAL_LOCATION_INPUT.reason,
        provenance: {
          kind: "existing-authorisation",
          source: FICTIONAL_AUTHORISATION_PROVENANCE.source,
        },
      }),
    },
    {
      name: "an authorisation with both",
      entry: {
        ...FICTIONAL_LOCATION_INPUT,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        provenance: FICTIONAL_AUTHORISATION_PROVENANCE,
      },
      file: FICTIONAL_LOCATION_INPUT.file,
      createRecord: (clause: ClauseAddress, recordPath: RepoPath) => ({
        kind: "authorised-location",
        clause: clause,
        mechanism: "walker",
        file: recordPath,
        reason: FICTIONAL_LOCATION_INPUT.reason,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        provenance: FICTIONAL_AUTHORISATION_PROVENANCE,
      }),
    },
    {
      name: "file debt with only a why chain",
      entry: FILE_CARVE_OUT,
      file: "src/legacy.ts",
      createRecord: (clause: ClauseAddress, recordPath: RepoPath) => ({
        kind: "file-carve-out",
        clause: clause,
        mechanism: "walker",
        file: recordPath,
        reason: FILE_CARVE_OUT.reason,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
      }),
    },
    {
      name: "file debt with only provenance",
      entry: {
        kind: "file-carve-out",
        clause: "CD-14#class-syntax",
        file: "src/legacy.ts",
        reason: FILE_CARVE_OUT.reason,
        provenance: FICTIONAL_DEBT_PROVENANCE,
      },
      file: "src/legacy.ts",
      createRecord: (clause: ClauseAddress, recordPath: RepoPath) => ({
        kind: "file-carve-out",
        clause: clause,
        mechanism: "walker",
        file: recordPath,
        reason: FILE_CARVE_OUT.reason,
        provenance: FICTIONAL_DEBT_PROVENANCE,
      }),
    },
    {
      name: "file debt with both",
      entry: { ...FILE_CARVE_OUT, provenance: FICTIONAL_DEBT_PROVENANCE },
      file: "src/legacy.ts",
      createRecord: (clause: ClauseAddress, recordPath: RepoPath) => ({
        kind: "file-carve-out",
        clause: clause,
        mechanism: "walker",
        file: recordPath,
        reason: FILE_CARVE_OUT.reason,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        provenance: FICTIONAL_DEBT_PROVENANCE,
      }),
    },
  ] as const)("preserves the evidence of $name", ({ entry, file, createRecord }) => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const recordFile = createRepoPath(file);
    assert(recordFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const record = createRecord(classSyntax.value, recordFile.value);

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({ records: [record], invalid: [] });
  });

  it("refuses authorisation with neither evidence form at its original index, and holds file debt with neither as debt", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });

    const reading = parseExceptionEntries({
      entries: [
        { place: at0, entry: FICTIONAL_LOCATION_INPUT },
        {
          place: at1,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: FILE_CARVE_OUT.reason,
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "file-carve-out",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/legacy.ts",
          reason: FILE_CARVE_OUT.reason,
        },
      ],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "evidence-refused",
            fields: [{ kind: "field-refused", path: [], refusal: { kind: "fits-no-form" } }],
          },
        },
      ],
    });
  });

  it.each([
    {
      name: "an authorisation whose short why chain sits beside provenance",
      entry: {
        ...FICTIONAL_LOCATION_INPUT,
        whyChain: SHORT_CHAIN,
        provenance: FICTIONAL_AUTHORISATION_PROVENANCE,
      },
      problem: {
        kind: "why-chain-refused",
        judged: "as-stated",
        faults: [{ kind: "whys-not-five" }],
      },
    },
    {
      name: "an authorisation whose provenance source is blank",
      entry: {
        ...FICTIONAL_LOCATION_INPUT,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        provenance: { ...FICTIONAL_AUTHORISATION_PROVENANCE, source: " \t " },
      },
      problem: {
        kind: "evidence-refused",
        fields: [
          {
            kind: "field-refused",
            path: ["provenance", "source"],
            refusal: { kind: "text-misformed", form: "recorded-text" },
          },
        ],
      },
    },
    {
      name: "an authorisation whose provenance decision is blank",
      entry: {
        ...FICTIONAL_LOCATION_INPUT,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        provenance: { ...FICTIONAL_AUTHORISATION_PROVENANCE, decision: " \n " },
      },
      problem: {
        kind: "evidence-refused",
        fields: [
          {
            kind: "field-refused",
            path: ["provenance", "decision"],
            refusal: { kind: "text-misformed", form: "recorded-text" },
          },
        ],
      },
    },
    {
      name: "an authorisation whose provenance has a field it does not know",
      entry: {
        ...FICTIONAL_LOCATION_INPUT,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        provenance: { ...FICTIONAL_AUTHORISATION_PROVENANCE, permission: "extra field" },
      },
      problem: {
        kind: "evidence-refused",
        fields: [
          {
            kind: "field-refused",
            path: ["provenance", "permission"],
            refusal: { kind: "key-not-allowed" },
          },
        ],
      },
    },
    {
      name: "file debt whose short why chain sits beside provenance",
      entry: { ...FILE_CARVE_OUT, whyChain: SHORT_CHAIN, provenance: FICTIONAL_DEBT_PROVENANCE },
      problem: {
        kind: "why-chain-refused",
        judged: "as-stated",
        faults: [{ kind: "whys-not-five" }],
      },
    },
    {
      name: "file debt carrying an authorisation's provenance",
      entry: { ...FILE_CARVE_OUT, provenance: FICTIONAL_AUTHORISATION_PROVENANCE },
      problem: {
        kind: "evidence-refused",
        fields: [{ kind: "field-refused", path: [], refusal: { kind: "fits-no-form" } }],
      },
    },
    {
      name: "file debt whose provenance has no decision",
      entry: {
        kind: "file-carve-out",
        clause: "CD-14#class-syntax",
        file: "src/debt-missing-decision.ts",
        reason: FILE_CARVE_OUT.reason,
        provenance: { kind: "inherited-debt", source: FICTIONAL_DEBT_PROVENANCE.source },
      },
      problem: {
        kind: "evidence-refused",
        fields: [{ kind: "field-refused", path: [], refusal: { kind: "fits-no-form" } }],
      },
    },
    {
      name: "file debt whose provenance decision is blank",
      entry: {
        kind: "file-carve-out",
        clause: "CD-14#class-syntax",
        file: "src/debt-blank-decision.ts",
        reason: FILE_CARVE_OUT.reason,
        provenance: { ...FICTIONAL_DEBT_PROVENANCE, decision: " \t " },
      },
      problem: {
        kind: "evidence-refused",
        fields: [
          {
            kind: "field-refused",
            path: ["provenance", "decision"],
            refusal: { kind: "text-misformed", form: "recorded-text" },
          },
        ],
      },
    },
    {
      name: "an authorisation carrying debt's provenance",
      entry: { ...FICTIONAL_LOCATION_INPUT, provenance: FICTIONAL_DEBT_PROVENANCE },
      problem: {
        kind: "evidence-refused",
        fields: [{ kind: "field-refused", path: [], refusal: { kind: "fits-no-form" } }],
      },
    },
  ] as const)("refuses $name, holding no record", ({ entry, problem }) => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem,
        },
      ],
    });
  });

  it("refuses a later authorisation of the same identity as a duplicate of the first valid one, whatever its evidence", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });
    const at2 = createPlace({ file: recordsFile.value, index: 2 });

    const reading = parseExceptionEntries({
      entries: [
        { place: at0, entry: FICTIONAL_LOCATION_INPUT },
        {
          place: at1,
          entry: { ...FICTIONAL_LOCATION_INPUT, provenance: FICTIONAL_AUTHORISATION_PROVENANCE },
        },
        {
          place: at2,
          entry: {
            ...FICTIONAL_LOCATION_INPUT,
            whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
            provenance: FICTIONAL_AUTHORISATION_PROVENANCE,
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    }).invalid;

    expect(reading).toEqual([
      {
        place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
        problem: {
          kind: "evidence-refused",
          fields: [{ kind: "field-refused", path: [], refusal: { kind: "fits-no-form" } }],
        },
      },
      {
        place: { layout: "single-file", file: "discipline-exceptions.json", index: 2 },
        problem: {
          kind: "duplicate",
          of: { layout: "single-file", file: "discipline-exceptions.json", index: 1 },
        },
      },
    ]);
  });

  it("refuses later file debt of the same identity as a duplicate of the first, whatever its evidence", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: FICTIONAL_LOCATION_INPUT.file,
            reason: FILE_CARVE_OUT.reason,
            provenance: FICTIONAL_DEBT_PROVENANCE,
          },
        },
        {
          place: at1,
          entry: {
            ...FILE_CARVE_OUT,
            file: FICTIONAL_LOCATION_INPUT.file,
            provenance: FICTIONAL_DEBT_PROVENANCE,
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    }).invalid;

    expect(reading).toEqual([
      {
        place: { layout: "single-file", file: "discipline-exceptions.json", index: 1 },
        problem: {
          kind: "duplicate",
          of: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
        },
      },
    ]);
  });

  it("keeps an authorisation and file debt on the same file apart", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: { ...FICTIONAL_LOCATION_INPUT, provenance: FICTIONAL_AUTHORISATION_PROVENANCE },
        },
        {
          place: at1,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: FICTIONAL_LOCATION_INPUT.file,
            reason: FILE_CARVE_OUT.reason,
            provenance: FICTIONAL_DEBT_PROVENANCE,
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "authorised-location",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: FICTIONAL_LOCATION_INPUT.file,
          reason: FICTIONAL_LOCATION_INPUT.reason,
          provenance: FICTIONAL_AUTHORISATION_PROVENANCE,
        },
        {
          kind: "file-carve-out",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: FICTIONAL_LOCATION_INPUT.file,
          reason: FILE_CARVE_OUT.reason,
          provenance: FICTIONAL_DEBT_PROVENANCE,
        },
      ],
      invalid: [],
    });
  });
});

describe("non-exemptibility at the canonical boundary, for a clause whose discipline refuses exceptions", () => {
  it.each([
    {
      kind: "authorised-location",
      clause: "CD-1#any-cast",
      file: "src/unsafe.ts",
      reason: "fictional non-exemptibility input",
      whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
    },
    {
      kind: "file-carve-out",
      clause: "CD-1#any-cast",
      file: "src/unsafe.ts",
      reason: "fictional non-exemptibility input",
      whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
    },
    {
      kind: "clause-wide-carve-out",
      clause: "CD-1#any-cast",
      reason: "fictional non-exemptibility input",
      whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
    },
  ] as const)("refuses an adopted any clause for $kind", (entry) => {
    const cd1 = createDisciplineId("CD-1");
    assert(cd1.outcome === "ok");
    const anyCast = createClauseId("any-cast");
    assert(anyCast.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry }],
      selection: {
        selected: [
          {
            address: {
              ruleSet: TOOL_RULE_SET,
              discipline: cd1.value,
              clause: anyCast.value,
            },
            mechanism: "walker",
            exceptions: "refused",
          },
        ],
        uncovered: [],
        notAdopted: [],
        notRun: [],
        editions: [],
      },
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "non-exemptible-clause",
            clause: { ruleSet: "hone", discipline: "CD-1", clause: "any-cast" },
          },
        },
      ],
    });
  });
});

const IMPORT_SOURCE = ".constitution-carve-outs/cd-14.json";

const IMPORTED_CARVE_OUT = {
  kind: "file-carve-out",
  clause: "CD-14#class-syntax",
  file: "src/legacy.ts",
  reason: "legacy class awaiting paydown",
  provenance: {
    kind: "inherited-debt",
    source: `${IMPORT_SOURCE}#0`,
    decision: "fictional migration fixture; not a live debt decision",
  },
} as const;

const IMPORTED_RECORD = {
  kind: "file-carve-out",
  clause: CLASS_SYNTAX,
  mechanism: "walker",
  file: "src/legacy.ts",
  reason: IMPORTED_CARVE_OUT.reason,
  provenance: IMPORTED_CARVE_OUT.provenance,
};

const baselineHolding = (request: {
  readonly entriesAtBase: readonly StructuralExceptionEntry[];
  readonly sourceTextsAtBase: ReadonlyMap<RepoPath, string>;
}): ExceptionBaseline => ({ measured: "yes", ...request, basePathOfRenamed: new Map() });

const NOTHING_AT_BASE = baselineHolding({ entriesAtBase: [], sourceTextsAtBase: new Map() });

describe("parseExceptionEntries imported records against the base revision", () => {
  it("accepts an imported record without a why-chain when base holds the same entry", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: IMPORTED_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [IMPORTED_CARVE_OUT],
        sourceTextsAtBase: new Map(),
      }),
    });

    expect(reading).toEqual({ records: [IMPORTED_RECORD], invalid: [] });
  });

  it("accepts an imported record without a why-chain when its provenance source lists the file at base", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const importSource = createRepoPath(IMPORT_SOURCE);
    assert(importSource.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: IMPORTED_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [],
        sourceTextsAtBase: new Map([
          [importSource.value, '[{ "files": ["src/legacy.ts"], "reason": "inherited" }]'],
        ]),
      }),
    });

    expect(reading).toEqual({ records: [IMPORTED_RECORD], invalid: [] });
  });

  it("refuses a new record without a why-chain whose provenance source is not at base", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const problem = {
      kind: "import-unverified",
      refusal: {
        kind: "source-not-listing",
        source: IMPORTED_CARVE_OUT.provenance.source,
        file: IMPORTED_CARVE_OUT.file,
        listing: IMPORT_SOURCE,
      },
      imported: "file-carve-out",
    } as const;

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: IMPORTED_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: NOTHING_AT_BASE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem,
        },
      ],
    });
  });

  it.each([
    { entry: IMPORTED_CARVE_OUT, listing: IMPORT_SOURCE },
    { entry: LOCATION, listing: ".constitution-authorised-locations/cd-14.json" },
  ])(
    "refuses a new $entry.kind naming the version 1 file its kind is listed in, and its kind's way out",
    ({ entry, listing }) => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
      assert(noTmpFiles.outcome === "ok");
      const recordsFile = createRepoPath(RECORDS_FILE);
      assert(recordsFile.outcome === "ok");
      const place = createPlace({ file: recordsFile.value, index: 0 });
      const problem = {
        kind: "import-unverified",
        refusal: {
          kind: "source-not-listing",
          source: entry.provenance.source,
          file: entry.file,
          listing,
        },
        imported: entry.kind,
      } as const;

      const reading = parseExceptionEntries({
        entries: [{ place, entry }],
        selection: createSelection({
          classSyntax: classSyntax.value,
          noTmpFiles: noTmpFiles.value,
        }),
        fileExceptionWhyChains: "required",
        baseline: NOTHING_AT_BASE,
      });

      expect(reading).toEqual({
        records: [],
        invalid: [
          {
            place,
            problem,
          },
        ],
      });
    },
  );

  it("refuses a new record without a why-chain whose provenance source at base does not list the file", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const importSource = createRepoPath(IMPORT_SOURCE);
    assert(importSource.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const problem = {
      kind: "import-unverified",
      refusal: {
        kind: "source-not-listing",
        source: IMPORTED_CARVE_OUT.provenance.source,
        file: IMPORTED_CARVE_OUT.file,
        listing: IMPORT_SOURCE,
      },
      imported: "file-carve-out",
    } as const;

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: IMPORTED_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [],
        sourceTextsAtBase: new Map([[importSource.value, '[{ "files": ["src/other.ts"] }]']]),
      }),
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem,
        },
      ],
    });
  });

  it("refuses an imported record edited since base until it carries a why-chain", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const baseline = baselineHolding({
      entriesAtBase: [IMPORTED_CARVE_OUT],
      sourceTextsAtBase: new Map(),
    });
    const edited = { ...IMPORTED_CARVE_OUT, reason: "legacy class, now partly paid down" };
    const problem = {
      kind: "import-unverified",
      refusal: { kind: "edited" },
      imported: "file-carve-out",
    } as const;

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: edited }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline,
    });
    const chainedReading = parseExceptionEntries({
      entries: [{ place: at0, entry: { ...edited, whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN } }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline,
    });

    expect({ reading, chainedInvalid: chainedReading.invalid }).toEqual({
      reading: {
        records: [],
        invalid: [
          {
            place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
            problem,
          },
        ],
      },
      chainedInvalid: [],
    });
  });

  it("refuses a new record whose provenance source mentions the file outside any entry's files", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const importSource = createRepoPath(IMPORT_SOURCE);
    assert(importSource.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const problem = {
      kind: "import-unverified",
      refusal: {
        kind: "source-not-listing",
        source: IMPORTED_CARVE_OUT.provenance.source,
        file: IMPORTED_CARVE_OUT.file,
        listing: IMPORT_SOURCE,
      },
      imported: "file-carve-out",
    } as const;

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: IMPORTED_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [],
        sourceTextsAtBase: new Map([
          [
            importSource.value,
            '[{ "files": ["src/other.ts"], "reason": "src/legacy.ts was paid down" }]',
          ],
        ]),
      }),
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem,
        },
      ],
    });
  });

  it("refuses a new record whose provenance source entry index lists a different file", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const importSource = createRepoPath(IMPORT_SOURCE);
    assert(importSource.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const problem = {
      kind: "import-unverified",
      refusal: {
        kind: "source-not-listing",
        source: ".constitution-carve-outs/cd-14.json#1",
        file: IMPORTED_CARVE_OUT.file,
        listing: IMPORT_SOURCE,
      },
      imported: "file-carve-out",
    } as const;

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: {
            ...IMPORTED_CARVE_OUT,
            provenance: { ...IMPORTED_CARVE_OUT.provenance, source: `${IMPORT_SOURCE}#1` },
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [],
        sourceTextsAtBase: new Map([
          [importSource.value, '[{ "files": ["src/legacy.ts"] }, { "files": ["src/other.ts"] }]'],
        ]),
      }),
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem,
        },
      ],
    });
  });

  it("refuses a new record whose provenance source belongs to a different discipline", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const otherDisciplineSource = createRepoPath(".constitution-carve-outs/cd-15.json");
    assert(otherDisciplineSource.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const problem = {
      kind: "import-unverified",
      refusal: {
        kind: "source-not-listing",
        source: ".constitution-carve-outs/cd-15.json#0",
        file: IMPORTED_CARVE_OUT.file,
        listing: IMPORT_SOURCE,
      },
      imported: "file-carve-out",
    } as const;

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: {
            ...IMPORTED_CARVE_OUT,
            provenance: {
              ...IMPORTED_CARVE_OUT.provenance,
              source: `${otherDisciplineSource.value}#0`,
            },
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [],
        sourceTextsAtBase: new Map([
          [otherDisciplineSource.value, '[{ "files": ["src/legacy.ts"] }]'],
        ]),
      }),
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem,
        },
      ],
    });
  });

  it("refuses a carve-out imported from an authorised-locations source", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const authorisationSource = createRepoPath(".constitution-authorised-locations/cd-14.json");
    assert(authorisationSource.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const problem = {
      kind: "import-unverified",
      refusal: {
        kind: "source-not-listing",
        source: ".constitution-authorised-locations/cd-14.json#0",
        file: IMPORTED_CARVE_OUT.file,
        listing: IMPORT_SOURCE,
      },
      imported: "file-carve-out",
    } as const;

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: {
            ...IMPORTED_CARVE_OUT,
            provenance: {
              ...IMPORTED_CARVE_OUT.provenance,
              source: `${authorisationSource.value}#0`,
            },
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [],
        sourceTextsAtBase: new Map([
          [authorisationSource.value, '[{ "files": ["src/legacy.ts"] }]'],
        ]),
      }),
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem,
        },
      ],
    });
  });

  it("refuses an imported record edited since base even while its provenance source still lists the file", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const importSource = createRepoPath(IMPORT_SOURCE);
    assert(importSource.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const problem = {
      kind: "import-unverified",
      refusal: { kind: "edited" },
      imported: "file-carve-out",
    } as const;

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: { ...IMPORTED_CARVE_OUT, reason: "legacy class, now partly paid down" },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [IMPORTED_CARVE_OUT],
        sourceTextsAtBase: new Map([[importSource.value, '[{ "files": ["src/legacy.ts"] }]']]),
      }),
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem,
        },
      ],
    });
  });

  it("refuses an import for a clause whose discipline refuses exceptions", () => {
    const cd1 = createDisciplineId("CD-1");
    assert(cd1.outcome === "ok");
    const anyCast = createClauseId("any-cast");
    assert(anyCast.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: { ...IMPORTED_CARVE_OUT, clause: "CD-1#any-cast" } }],
      selection: {
        selected: [
          {
            address: {
              ruleSet: TOOL_RULE_SET,
              discipline: cd1.value,
              clause: anyCast.value,
            },
            mechanism: "walker",
            exceptions: "refused",
          },
        ],
        uncovered: [],
        notAdopted: [],
        notRun: [],
        editions: [],
      },
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [IMPORTED_CARVE_OUT],
        sourceTextsAtBase: new Map(),
      }),
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "non-exemptible-clause",
            clause: { ruleSet: "hone", discipline: "CD-1", clause: "any-cast" },
          },
        },
      ],
    });
  });

  it("accepts an imported record without a why-chain while the base is unmeasured", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: IMPORTED_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({ records: [IMPORTED_RECORD], invalid: [] });
  });
});

const MOVED_IMPORTED_CARVE_OUT = {
  kind: "file-carve-out",
  clause: "CD-14#class-syntax",
  file: "src/moved/legacy.ts",
  reason: "legacy class awaiting paydown",
  provenance: {
    kind: "inherited-debt",
    source: ".constitution-carve-outs/cd-14.json#0",
    decision: "fictional migration fixture; not a live debt decision",
  },
} as const;

const MOVED_IMPORTED_RECORD = {
  kind: "file-carve-out",
  clause: CLASS_SYNTAX,
  mechanism: "walker",
  file: "src/moved/legacy.ts",
  reason: "legacy class awaiting paydown",
  provenance: {
    kind: "inherited-debt",
    source: ".constitution-carve-outs/cd-14.json#0",
    decision: "fictional migration fixture; not a live debt decision",
  },
};

const MOVED_LEGACY_CHAIN_CARVE_OUT = {
  kind: "file-carve-out",
  clause: "CD-14#class-syntax",
  file: "src/moved/legacy.ts",
  reason: "legacy class awaiting paydown",
  whyChain: LEGACY_WHY_CHAIN,
} as const;

const LEGACY_CHAIN_CARVE_OUT_AT_BASE = {
  kind: "file-carve-out",
  clause: "CD-14#class-syntax",
  file: "src/legacy.ts",
  reason: "legacy class awaiting paydown",
  whyChain: LEGACY_WHY_CHAIN,
} as const;

const createLegacyFileMoved = (paths: {
  readonly movedLegacy: RepoPath;
  readonly legacyAtBase: RepoPath;
}): RenamedPaths =>
  new Map([[paths.movedLegacy, { basePath: paths.legacyAtBase, content: "edited" }]]);

describe("parseExceptionEntries follows a file renamed since the base revision", () => {
  it("accepts an imported carve-out the base holds unchanged at the file's old path", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const movedLegacy = createRepoPath(MOVED_LEGACY);
    assert(movedLegacy.outcome === "ok");
    const legacyAtBase = createRepoPath(LEGACY_AT_BASE);
    assert(legacyAtBase.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: MOVED_IMPORTED_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [IMPORTED_CARVE_OUT],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: createLegacyFileMoved({
          movedLegacy: movedLegacy.value,
          legacyAtBase: legacyAtBase.value,
        }),
      },
    });

    expect(reading).toEqual({ records: [MOVED_IMPORTED_RECORD], invalid: [] });
  });

  it("accepts a new imported carve-out whose provenance source at base lists the file's old path", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const importSource = createRepoPath(IMPORT_SOURCE);
    assert(importSource.outcome === "ok");
    const movedLegacy = createRepoPath(MOVED_LEGACY);
    assert(movedLegacy.outcome === "ok");
    const legacyAtBase = createRepoPath(LEGACY_AT_BASE);
    assert(legacyAtBase.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: MOVED_IMPORTED_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [],
        sourceTextsAtBase: new Map([[importSource.value, '[{ "files": ["src/legacy.ts"] }]']]),
        basePathOfRenamed: createLegacyFileMoved({
          movedLegacy: movedLegacy.value,
          legacyAtBase: legacyAtBase.value,
        }),
      },
    });

    expect(reading).toEqual({ records: [MOVED_IMPORTED_RECORD], invalid: [] });
  });

  it("accepts a new imported authorised location whose provenance source at base lists the file's old path", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const authorisationSource = createRepoPath(".constitution-authorised-locations/cd-14.json");
    assert(authorisationSource.outcome === "ok");
    const movedLegacy = createRepoPath(MOVED_LEGACY);
    assert(movedLegacy.outcome === "ok");
    const legacyAtBase = createRepoPath(LEGACY_AT_BASE);
    assert(legacyAtBase.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const movedImportedLocation = {
      kind: "authorised-location",
      clause: "CD-14#class-syntax",
      file: "src/moved/legacy.ts",
      reason: "the wrapping factory for the library",
      provenance: {
        kind: "existing-authorisation",
        source: ".constitution-authorised-locations/cd-14.json#0",
      },
    } as const;

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: movedImportedLocation }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [],
        sourceTextsAtBase: new Map([
          [authorisationSource.value, '[{ "files": ["src/legacy.ts"] }]'],
        ]),
        basePathOfRenamed: createLegacyFileMoved({
          movedLegacy: movedLegacy.value,
          legacyAtBase: legacyAtBase.value,
        }),
      },
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "authorised-location",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/moved/legacy.ts",
          reason: "the wrapping factory for the library",
          provenance: {
            kind: "existing-authorisation",
            source: ".constitution-authorised-locations/cd-14.json#0",
          },
        },
      ],
      invalid: [],
    });
  });

  it("accepts a legacy chain the base holds unchanged at the file's old path", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const movedLegacy = createRepoPath(MOVED_LEGACY);
    assert(movedLegacy.outcome === "ok");
    const legacyAtBase = createRepoPath(LEGACY_AT_BASE);
    assert(legacyAtBase.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: MOVED_LEGACY_CHAIN_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [LEGACY_CHAIN_CARVE_OUT_AT_BASE],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: createLegacyFileMoved({
          movedLegacy: movedLegacy.value,
          legacyAtBase: legacyAtBase.value,
        }),
      },
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "file-carve-out",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/moved/legacy.ts",
          reason: "legacy class awaiting paydown",
          whyChain: LEGACY_WHY_CHAIN,
        },
      ],
      invalid: [],
    });
  });

  it("refuses an imported record whose file moved and whose reason was also edited, though its provenance source lists the old path", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const importSource = createRepoPath(IMPORT_SOURCE);
    assert(importSource.outcome === "ok");
    const movedLegacy = createRepoPath(MOVED_LEGACY);
    assert(movedLegacy.outcome === "ok");
    const legacyAtBase = createRepoPath(LEGACY_AT_BASE);
    assert(legacyAtBase.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const problem = {
      kind: "import-unverified",
      refusal: { kind: "edited" },
      imported: "file-carve-out",
    } as const;

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: { ...MOVED_IMPORTED_CARVE_OUT, reason: "legacy class, now partly paid down" },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [IMPORTED_CARVE_OUT],
        sourceTextsAtBase: new Map([[importSource.value, '[{ "files": ["src/legacy.ts"] }]']]),
        basePathOfRenamed: createLegacyFileMoved({
          movedLegacy: movedLegacy.value,
          legacyAtBase: legacyAtBase.value,
        }),
      },
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: at0,
          problem,
        },
      ],
    });
  });

  it("refuses a legacy chain whose file moved and whose reason was also edited", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const movedLegacy = createRepoPath(MOVED_LEGACY);
    assert(movedLegacy.outcome === "ok");
    const legacyAtBase = createRepoPath(LEGACY_AT_BASE);
    assert(legacyAtBase.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: {
            ...MOVED_LEGACY_CHAIN_CARVE_OUT,
            reason: "legacy class, now partly paid down",
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [LEGACY_CHAIN_CARVE_OUT_AT_BASE],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: createLegacyFileMoved({
          movedLegacy: movedLegacy.value,
          legacyAtBase: legacyAtBase.value,
        }),
      },
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: at0,
          problem: {
            kind: "why-chain-refused",
            judged: "as-new-or-edited",
            faults: [{ kind: "root-evidence-missing" }, { kind: "readback-missing" }],
          },
        },
      ],
    });
  });

  it.each([
    { name: "another file", listing: '[{ "files": ["src/other.ts"] }]' },
    { name: "only the file's new path", listing: '[{ "files": ["src/moved/legacy.ts"] }]' },
  ])(
    "refuses a new imported record whose file moved when its provenance source at base lists $name",
    ({ listing }) => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
      assert(noTmpFiles.outcome === "ok");
      const recordsFile = createRepoPath(RECORDS_FILE);
      assert(recordsFile.outcome === "ok");
      const importSource = createRepoPath(IMPORT_SOURCE);
      assert(importSource.outcome === "ok");
      const movedLegacy = createRepoPath(MOVED_LEGACY);
      assert(movedLegacy.outcome === "ok");
      const legacyAtBase = createRepoPath(LEGACY_AT_BASE);
      assert(legacyAtBase.outcome === "ok");
      const at0 = createPlace({ file: recordsFile.value, index: 0 });
      const problem = {
        kind: "import-unverified",
        refusal: {
          kind: "source-not-listing",
          source: IMPORTED_CARVE_OUT.provenance.source,
          file: legacyAtBase.value,
          listing: IMPORT_SOURCE,
        },
        imported: "file-carve-out",
      } as const;

      const reading = parseExceptionEntries({
        entries: [{ place: at0, entry: MOVED_IMPORTED_CARVE_OUT }],
        selection: createSelection({
          classSyntax: classSyntax.value,
          noTmpFiles: noTmpFiles.value,
        }),
        fileExceptionWhyChains: "required",
        baseline: {
          measured: "yes",
          entriesAtBase: [],
          sourceTextsAtBase: new Map([[importSource.value, listing]]),
          basePathOfRenamed: createLegacyFileMoved({
            movedLegacy: movedLegacy.value,
            legacyAtBase: legacyAtBase.value,
          }),
        },
      });

      expect(reading).toEqual({
        records: [],
        invalid: [
          {
            place: at0,
            problem,
          },
        ],
      });
    },
  );

  it("accepts a moved record whose reason names another renamed file, repointed to its new path", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const legacy = { moved: MOVED_LEGACY, base: LEGACY_AT_BASE };
    assert(areRepoPaths(legacy));
    const proof = { moved: MOVED_PROOF, base: PROOF_AT_BASE };
    assert(areRepoPaths(proof));
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/moved/legacy.ts",
            reason: "paid down once tools/install-proof.ts stops importing it",
            provenance: IMPORTED_CARVE_OUT.provenance,
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [
          {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "paid down once scripts/install-proof.ts stops importing it",
            provenance: IMPORTED_CARVE_OUT.provenance,
          },
        ],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: new Map([
          [legacy.moved, { basePath: legacy.base, content: "edited" }],
          [proof.moved, { basePath: proof.base, content: "edited" }],
        ]),
      },
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "file-carve-out",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/moved/legacy.ts",
          reason: "paid down once tools/install-proof.ts stops importing it",
          provenance: IMPORTED_CARVE_OUT.provenance,
        },
      ],
      invalid: [],
    });
  });

  it.each([
    {
      name: "a changed word beside the repointed path",
      baseReason: "paid down once scripts/install-proof.ts stops importing it",
      reason: "paid down once tools/install-proof.ts stops requiring it",
    },
    {
      name: "a path repointed inside a longer path git did not rename",
      baseReason: "paid down once scripts/install-proof.tsx stops importing it",
      reason: "paid down once tools/install-proof.tsx stops importing it",
    },
  ])("refuses as edited a moved record whose reason holds $name", ({ baseReason, reason }) => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const legacy = { moved: MOVED_LEGACY, base: LEGACY_AT_BASE };
    assert(areRepoPaths(legacy));
    const proof = { moved: MOVED_PROOF, base: PROOF_AT_BASE };
    assert(areRepoPaths(proof));
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const problem = {
      kind: "import-unverified",
      refusal: { kind: "edited" },
      imported: "file-carve-out",
    } as const;

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/moved/legacy.ts",
            reason,
            provenance: IMPORTED_CARVE_OUT.provenance,
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [
          {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: baseReason,
            provenance: IMPORTED_CARVE_OUT.provenance,
          },
        ],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: new Map([
          [legacy.moved, { basePath: legacy.base, content: "edited" }],
          [proof.moved, { basePath: proof.base, content: "edited" }],
        ]),
      },
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: at0,
          problem,
        },
      ],
    });
  });

  it("accepts a record left as the base holds it, though git renamed the file it names", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const movedLegacy = createRepoPath(MOVED_LEGACY);
    assert(movedLegacy.outcome === "ok");
    const legacyAtBase = createRepoPath(LEGACY_AT_BASE);
    assert(legacyAtBase.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "legacy class awaiting paydown",
            provenance: IMPORTED_CARVE_OUT.provenance,
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [
          {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "legacy class awaiting paydown",
            provenance: IMPORTED_CARVE_OUT.provenance,
          },
        ],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: new Map([
          [movedLegacy.value, { basePath: legacyAtBase.value, content: "edited" }],
        ]),
      },
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "file-carve-out",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/legacy.ts",
          reason: "legacy class awaiting paydown",
          provenance: IMPORTED_CARVE_OUT.provenance,
        },
      ],
      invalid: [],
    });
  });

  it("accepts a legacy chain for an unmoved file, left as the base holds it, whose reason names a renamed file", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const movedLegacy = createRepoPath(MOVED_LEGACY);
    assert(movedLegacy.outcome === "ok");
    const legacyAtBase = createRepoPath(LEGACY_AT_BASE);
    assert(legacyAtBase.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/other.ts",
            reason: "held until src/legacy.ts is paid down",
            whyChain: LEGACY_WHY_CHAIN,
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [
          {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/other.ts",
            reason: "held until src/legacy.ts is paid down",
            whyChain: LEGACY_WHY_CHAIN,
          },
        ],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: new Map([
          [movedLegacy.value, { basePath: legacyAtBase.value, content: "edited" }],
        ]),
      },
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "file-carve-out",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/other.ts",
          reason: "held until src/legacy.ts is paid down",
          whyChain: LEGACY_WHY_CHAIN,
        },
      ],
      invalid: [],
    });
  });

  it("refuses as edited an imported record that keeps its renamed file's old path and changes its reason, though its provenance source lists that path", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const importSource = createRepoPath(IMPORT_SOURCE);
    assert(importSource.outcome === "ok");
    const legacy = { moved: MOVED_LEGACY, base: LEGACY_AT_BASE };
    assert(areRepoPaths(legacy));
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const problem = {
      kind: "import-unverified",
      refusal: { kind: "edited" },
      imported: "file-carve-out",
    } as const;

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "legacy class, now partly paid down",
            provenance: IMPORTED_CARVE_OUT.provenance,
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [
          {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "legacy class awaiting paydown",
            provenance: IMPORTED_CARVE_OUT.provenance,
          },
        ],
        sourceTextsAtBase: new Map([[importSource.value, '[{ "files": ["src/legacy.ts"] }]']]),
        basePathOfRenamed: new Map([[legacy.moved, { basePath: legacy.base, content: "edited" }]]),
      },
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: at0,
          problem,
        },
      ],
    });
  });

  it.each([
    {
      name: "a fullwidth at sign",
      baseReason: "held until src/＠x/a.ts is paid down",
      reason: "held until src/＠y/a.ts is paid down",
    },
    {
      name: "a plus sign",
      baseReason: "held until src/+x/a.ts is paid down",
      reason: "held until src/+y/a.ts is paid down",
    },
    {
      name: "a tilde",
      baseReason: "held until src/~x/a.ts is paid down",
      reason: "held until src/~y/a.ts is paid down",
    },
  ])(
    "refuses as edited a record whose reason repoints a renamed path found inside a longer path after $name",
    ({ baseReason, reason }) => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
      assert(noTmpFiles.outcome === "ok");
      const recordsFile = createRepoPath(RECORDS_FILE);
      assert(recordsFile.outcome === "ok");
      const renamed = { moved: "y/a.ts", base: "x/a.ts" };
      assert(areRepoPaths(renamed));
      const at0 = createPlace({ file: recordsFile.value, index: 0 });
      const problem = {
        kind: "import-unverified",
        refusal: { kind: "edited" },
        imported: "file-carve-out",
      } as const;

      const reading = parseExceptionEntries({
        entries: [
          {
            place: at0,
            entry: {
              kind: "file-carve-out",
              clause: "CD-14#class-syntax",
              file: "src/legacy.ts",
              reason,
              provenance: IMPORTED_CARVE_OUT.provenance,
            },
          },
        ],
        selection: createSelection({
          classSyntax: classSyntax.value,
          noTmpFiles: noTmpFiles.value,
        }),
        fileExceptionWhyChains: "required",
        baseline: {
          measured: "yes",
          entriesAtBase: [
            {
              kind: "file-carve-out",
              clause: "CD-14#class-syntax",
              file: "src/legacy.ts",
              reason: baseReason,
              provenance: IMPORTED_CARVE_OUT.provenance,
            },
          ],
          sourceTextsAtBase: new Map(),
          basePathOfRenamed: new Map([
            [renamed.moved, { basePath: renamed.base, content: "edited" }],
          ]),
        },
      });

      expect(reading).toEqual({
        records: [],
        invalid: [
          {
            place: at0,
            problem,
          },
        ],
      });
    },
  );

  it("accepts a record whose reason repoints a renamed path that ends a sentence", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const renamedTo = createRepoPath("y/a.ts");
    assert(renamedTo.outcome === "ok");
    const renamedFrom = createRepoPath("x/a.ts");
    assert(renamedFrom.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "held until it stops importing y/a.ts.",
            provenance: IMPORTED_CARVE_OUT.provenance,
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [
          {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "held until it stops importing x/a.ts.",
            provenance: IMPORTED_CARVE_OUT.provenance,
          },
        ],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: new Map([
          [renamedTo.value, { basePath: renamedFrom.value, content: "edited" }],
        ]),
      },
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "file-carve-out",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/legacy.ts",
          reason: "held until it stops importing y/a.ts.",
          provenance: IMPORTED_CARVE_OUT.provenance,
        },
      ],
      invalid: [],
    });
  });

  it("judges a record whose file was not renamed by its own path, whatever else moved", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const importSource = createRepoPath(IMPORT_SOURCE);
    assert(importSource.outcome === "ok");
    const movedOther = createRepoPath("src/moved/other.ts");
    assert(movedOther.outcome === "ok");
    const otherAtBase = createRepoPath("src/other.ts");
    assert(otherAtBase.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: IMPORTED_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [],
        sourceTextsAtBase: new Map([[importSource.value, '[{ "files": ["src/legacy.ts"] }]']]),
        basePathOfRenamed: new Map([
          [movedOther.value, { basePath: otherAtBase.value, content: "edited" }],
        ]),
      },
    });

    expect(reading).toEqual({ records: [IMPORTED_RECORD], invalid: [] });
  });

  it("refuses a record at a new path that git did not see renamed, though the provenance source lists another path", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const importSource = createRepoPath(IMPORT_SOURCE);
    assert(importSource.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const problem = {
      kind: "import-unverified",
      refusal: {
        kind: "source-not-listing",
        source: IMPORTED_CARVE_OUT.provenance.source,
        file: MOVED_IMPORTED_CARVE_OUT.file,
        listing: IMPORT_SOURCE,
      },
      imported: "file-carve-out",
    } as const;

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: MOVED_IMPORTED_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [IMPORTED_CARVE_OUT],
        sourceTextsAtBase: new Map([[importSource.value, '[{ "files": ["src/legacy.ts"] }]']]),
        basePathOfRenamed: new Map(),
      },
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: at0,
          problem,
        },
      ],
    });
  });
});

const REASONED_LOCATION = {
  kind: "authorised-location",
  clause: "CD-14#class-syntax",
  file: "src/factory.ts",
  reason: "the wrapping factory for the library",
} as const;

const REASONED_CARVE_OUT = {
  kind: "file-carve-out",
  clause: "CD-14#class-syntax",
  file: "src/legacy.ts",
  reason: "legacy class awaiting paydown",
} as const;

const parseWithOptionalWhyChains = (request: {
  readonly entries: readonly PlacedEntry[];
  readonly selection: Selection;
  readonly baseline: ExceptionBaseline;
}) => parseExceptionEntries({ ...request, fileExceptionWhyChains: "optional" });

describe("parseExceptionEntries when file exception why-chains are optional", () => {
  it("accepts an authorised location and a file carve-out that give only a reason", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });

    const reading = parseWithOptionalWhyChains({
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      entries: [
        { place: at0, entry: REASONED_LOCATION },
        { place: at1, entry: REASONED_CARVE_OUT },
      ],
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [
        { ...REASONED_LOCATION, clause: CLASS_SYNTAX, mechanism: "walker" },
        { ...REASONED_CARVE_OUT, clause: CLASS_SYNTAX, mechanism: "walker" },
      ],
      invalid: [],
    });
  });

  it("accepts a reason-only record that is new since a base revision holding no exceptions", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });

    const reading = parseWithOptionalWhyChains({
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      entries: [
        { place: at0, entry: REASONED_LOCATION },
        { place: at1, entry: REASONED_CARVE_OUT },
      ],
      baseline: NOTHING_AT_BASE,
    }).invalid;

    expect(reading).toEqual([]);
  });

  it("refuses a reason-only authorised location whose reason is blank", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });

    const reading = parseWithOptionalWhyChains({
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      entries: [
        { place: at0, entry: { ...REASONED_LOCATION, reason: "" } },
        { place: at1, entry: { ...REASONED_LOCATION, file: "src/blank.ts", reason: " \t " } },
      ],
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "evidence-refused",
            fields: [
              {
                kind: "field-refused",
                path: ["reason"],
                refusal: { kind: "text-misformed", form: "recorded-text" },
              },
            ],
          },
        },
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 1 },
          problem: {
            kind: "evidence-refused",
            fields: [
              {
                kind: "field-refused",
                path: ["reason"],
                refusal: { kind: "text-misformed", form: "recorded-text" },
              },
            ],
          },
        },
      ],
    });
  });

  it.each([
    ["authorised location", REASONED_LOCATION],
    ["file carve-out", REASONED_CARVE_OUT],
  ] as const)(
    "judges a reason-only-shaped %s that also carries a why-chain on that chain",
    (_label, entry) => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
      assert(noTmpFiles.outcome === "ok");
      const recordsFile = createRepoPath(RECORDS_FILE);
      assert(recordsFile.outcome === "ok");
      const at0 = createPlace({ file: recordsFile.value, index: 0 });
      const at1 = createPlace({ file: recordsFile.value, index: 1 });

      const reading = parseWithOptionalWhyChains({
        selection: createSelection({
          classSyntax: classSyntax.value,
          noTmpFiles: noTmpFiles.value,
        }),
        entries: [
          { place: at0, entry: { ...entry, whyChain: SHORT_CHAIN } },
          {
            place: at1,
            entry: { ...entry, file: "src/chained.ts", whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN },
          },
        ],
        baseline: UNMEASURED_EXCEPTION_BASELINE,
      });

      expect(reading).toEqual({
        records: [
          {
            ...entry,
            file: "src/chained.ts",
            clause: CLASS_SYNTAX,
            mechanism: "walker",
            whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
          },
        ],
        invalid: [
          {
            place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
            problem: {
              kind: "why-chain-refused",
              judged: "as-stated",
              faults: [{ kind: "whys-not-five" }],
            },
          },
        ],
      });
    },
  );

  it("keeps a blank reason beside a why-chain as it is while file exception why-chains are required", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: { ...FILE_CARVE_OUT, reason: "" } }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    }).invalid;

    expect(reading).toEqual([]);
  });

  it("still verifies provenance a file record supplies against the base revision", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const problem = {
      kind: "import-unverified",
      refusal: {
        kind: "source-not-listing",
        source: IMPORTED_CARVE_OUT.provenance.source,
        file: IMPORTED_CARVE_OUT.file,
        listing: IMPORT_SOURCE,
      },
      imported: "file-carve-out",
    } as const;

    const reading = parseWithOptionalWhyChains({
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      entries: [{ place: at0, entry: IMPORTED_CARVE_OUT }],
      baseline: NOTHING_AT_BASE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem,
        },
      ],
    });
  });

  it("still refuses malformed provenance a file record supplies", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseWithOptionalWhyChains({
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      entries: [
        {
          place: at0,
          entry: {
            ...REASONED_CARVE_OUT,
            provenance: { ...FICTIONAL_DEBT_PROVENANCE, decision: " \t " },
          },
        },
      ],
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "evidence-refused",
            fields: [
              {
                kind: "field-refused",
                path: ["provenance", "decision"],
                refusal: { kind: "text-misformed", form: "recorded-text" },
              },
            ],
          },
        },
      ],
    });
  });

  it("still judges a clause-wide carve-out's why-chain", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const reasonedClauseWide = {
      kind: "clause-wide-carve-out",
      clause: "team/TM-1#no-tmp-files",
      reason: "the whole clause is held",
    } as const;

    const reading = parseWithOptionalWhyChains({
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      entries: [{ place: at0, entry: { ...reasonedClauseWide, whyChain: "because" } }],
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "why-chain-refused",
            judged: "as-stated",
            faults: [
              {
                kind: "field-refused",
                path: ["whyChain"],
                refusal: { kind: "wrong-type", type: "object" },
              },
            ],
          },
        },
      ],
    });
  });

  it("still refuses a reason-only record for a clause whose discipline refuses exceptions", () => {
    const cd1 = createDisciplineId("CD-1");
    assert(cd1.outcome === "ok");
    const anyCast = createClauseId("any-cast");
    assert(anyCast.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: { ...REASONED_CARVE_OUT, clause: "CD-1#any-cast" } }],
      selection: {
        selected: [
          {
            address: {
              ruleSet: TOOL_RULE_SET,
              discipline: cd1.value,
              clause: anyCast.value,
            },
            mechanism: "walker",
            exceptions: "refused",
          },
        ],
        uncovered: [],
        notAdopted: [],
        notRun: [],
        editions: [],
      },
      fileExceptionWhyChains: "optional",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    }).invalid;

    expect(reading).toEqual([
      {
        place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
        problem: {
          kind: "non-exemptible-clause",
          clause: { ruleSet: "hone", discipline: "CD-1", clause: "any-cast" },
        },
      },
    ]);
  });

  it("refuses a reason-only authorised location as evidence-refused while file exception why-chains are required", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: REASONED_LOCATION }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: NOTHING_AT_BASE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "evidence-refused",
            fields: [{ kind: "field-refused", path: [], refusal: { kind: "fits-no-form" } }],
          },
        },
      ],
    });
  });
});

describe("parseExceptionEntries holds a file carve-out as debt, which needs no why-chain whatever fileExceptionWhyChains says", () => {
  it.each(["required", "optional"] as const)(
    "accepts a reason-only file carve-out while file exception why-chains are %s",
    (fileExceptionWhyChains) => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
      assert(noTmpFiles.outcome === "ok");
      const recordsFile = createRepoPath(RECORDS_FILE);
      assert(recordsFile.outcome === "ok");
      const at0 = createPlace({ file: recordsFile.value, index: 0 });

      const reading = parseExceptionEntries({
        entries: [{ place: at0, entry: REASONED_CARVE_OUT }],
        selection: createSelection({
          classSyntax: classSyntax.value,
          noTmpFiles: noTmpFiles.value,
        }),
        fileExceptionWhyChains,
        baseline: NOTHING_AT_BASE,
      });

      expect(reading).toEqual({
        records: [{ ...REASONED_CARVE_OUT, clause: CLASS_SYNTAX, mechanism: "walker" }],
        invalid: [],
      });
    },
  );

  it.each(["required", "optional"] as const)(
    "accepts a file carve-out that gives no reason, or a blank one, while file exception why-chains are %s",
    (fileExceptionWhyChains) => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
      assert(noTmpFiles.outcome === "ok");
      const recordsFile = createRepoPath(RECORDS_FILE);
      assert(recordsFile.outcome === "ok");
      const at0 = createPlace({ file: recordsFile.value, index: 0 });
      const at1 = createPlace({ file: recordsFile.value, index: 1 });
      const bare = {
        kind: "file-carve-out",
        clause: "CD-14#class-syntax",
        file: "src/legacy.ts",
      } as const;

      const reading = parseExceptionEntries({
        entries: [
          { place: at0, entry: bare },
          { place: at1, entry: { ...bare, file: "src/blank.ts", reason: " " } },
        ],
        selection: createSelection({
          classSyntax: classSyntax.value,
          noTmpFiles: noTmpFiles.value,
        }),
        fileExceptionWhyChains,
        baseline: NOTHING_AT_BASE,
      });

      expect(reading).toEqual({
        records: [
          { ...bare, clause: CLASS_SYNTAX, mechanism: "walker" },
          { ...bare, file: "src/blank.ts", reason: " ", clause: CLASS_SYNTAX, mechanism: "walker" },
        ],
        invalid: [],
      });
    },
  );

  it("accepts a file carve-out with a why-chain and no reason", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    }).invalid;

    expect(reading).toEqual([]);
  });

  it("reads a records document whose file carve-out gives no reason", () => {
    const entries = mapDocumentToExceptionEntries({
      document: {
        version: 1,
        exceptions: [
          { kind: "file-carve-out", clause: "CD-14#class-syntax", file: "src/legacy.ts" },
        ],
      },
    });

    expect(entries).toEqual({
      outcome: "ok",
      value: [{ kind: "file-carve-out", clause: "CD-14#class-syntax", file: "src/legacy.ts" }],
    });
  });

  it.each([
    {
      kind: "authorised-location",
      clause: "CD-14#class-syntax",
      file: "src/factory.ts",
      whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
    },
    {
      kind: "clause-wide-carve-out",
      clause: "CD-14#class-syntax",
      whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
    },
  ])("still refuses a records document whose $kind gives no reason", (entry) => {
    const entries = mapDocumentToExceptionEntries({
      document: { version: 1, exceptions: [entry] },
    });

    expect(entries).toEqual({
      outcome: "failed",
      error: [
        { kind: "field-refused", path: ["exceptions", 0, "reason"], refusal: { kind: "missing" } },
      ],
    });
  });

  it("still judges the why-chain and provenance a file carve-out supplies while file exception why-chains are required", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const at1 = createPlace({ file: recordsFile.value, index: 1 });
    const problem = {
      kind: "import-unverified",
      refusal: {
        kind: "source-not-listing",
        source: IMPORTED_CARVE_OUT.provenance.source,
        file: IMPORTED_CARVE_OUT.file,
        listing: IMPORT_SOURCE,
      },
      imported: "file-carve-out",
    } as const;

    const reading = parseExceptionEntries({
      entries: [
        { place: at0, entry: { ...REASONED_CARVE_OUT, whyChain: SHORT_CHAIN } },
        { place: at1, entry: IMPORTED_CARVE_OUT },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: NOTHING_AT_BASE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: at0,
          problem: {
            kind: "why-chain-refused",
            judged: "as-stated",
            faults: [{ kind: "whys-not-five" }],
          },
        },
        { place: at1, problem },
      ],
    });
  });
});

const LEGACY_CARVE_OUT = { ...FILE_CARVE_OUT, whyChain: LEGACY_WHY_CHAIN };

const LEGACY_RECORD = {
  kind: "file-carve-out",
  clause: CLASS_SYNTAX,
  mechanism: "walker",
  file: "src/legacy.ts",
  reason: FILE_CARVE_OUT.reason,
  whyChain: LEGACY_WHY_CHAIN,
};

describe("parseExceptionEntries judges a chain without rootCheck and readback by the legacy contract only while base holds it", () => {
  it("accepts a legacy chain whose entry base holds unchanged", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: LEGACY_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [LEGACY_CARVE_OUT],
        sourceTextsAtBase: new Map(),
      }),
    });

    expect(reading).toEqual({ records: [LEGACY_RECORD], invalid: [] });
  });

  it("accepts a legacy chain whose entry base holds unchanged at another position", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: LEGACY_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [LOCATION, LEGACY_CARVE_OUT],
        sourceTextsAtBase: new Map(),
      }),
    }).invalid;

    expect(reading).toEqual([]);
  });

  it("accepts a legacy chain when no base revision was measured, for the run to report as unmeasured", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: LEGACY_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({ records: [LEGACY_RECORD], invalid: [] });
  });

  it("refuses a legacy chain on an entry edited since base, as one judged new or edited", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const edited = { ...LEGACY_CARVE_OUT, reason: "legacy class, now partly paid down" };

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: edited }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [LEGACY_CARVE_OUT],
        sourceTextsAtBase: new Map(),
      }),
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "why-chain-refused",
            judged: "as-new-or-edited",
            faults: [{ kind: "root-evidence-missing" }, { kind: "readback-missing" }],
          },
        },
      ],
    });
  });

  it("refuses a legacy chain whose keys were reordered since base, as an edit", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const reordered = {
      ...FILE_CARVE_OUT,
      whyChain: {
        owner: LEGACY_WHY_CHAIN.owner,
        rootCause: LEGACY_WHY_CHAIN.rootCause,
        whys: LEGACY_WHY_CHAIN.whys,
      },
    };

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: reordered }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [LEGACY_CARVE_OUT],
        sourceTextsAtBase: new Map(),
      }),
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "why-chain-refused",
            judged: "as-new-or-edited",
            faults: [{ kind: "root-evidence-missing" }, { kind: "readback-missing" }],
          },
        },
      ],
    });
  });

  it("refuses a legacy chain on a new entry when base holds no exceptions file", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: LEGACY_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: NOTHING_AT_BASE,
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "why-chain-refused",
            judged: "as-new-or-edited",
            faults: [{ kind: "root-evidence-missing" }, { kind: "readback-missing" }],
          },
        },
      ],
    });
  });

  it("refuses a legacy chain when the base exceptions file does not parse, since base then holds no entries", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: LEGACY_CARVE_OUT }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: mapTextToExceptionEntries({ text: "{ not json" }),
        sourceTextsAtBase: new Map(),
      }),
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "why-chain-refused",
            judged: "as-new-or-edited",
            faults: [{ kind: "root-evidence-missing" }, { kind: "readback-missing" }],
          },
        },
      ],
    });
  });

  it("refuses a legacy chain unchanged since base that fails the earlier floor", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const ownerless = { ...FILE_CARVE_OUT, whyChain: { ...LEGACY_WHY_CHAIN, owner: "" } };

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: ownerless }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({ entriesAtBase: [ownerless], sourceTextsAtBase: new Map() }),
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "why-chain-refused",
            judged: "as-stated",
            faults: [{ kind: "owner-missing" }],
          },
        },
      ],
    });
  });

  it("judges a clause-wide carve-out's legacy chain against base too", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });
    const legacyClauseWide = { ...CLAUSE_WIDE, whyChain: LEGACY_WHY_CHAIN };

    const reading = parseExceptionEntries({
      entries: [{ place: at0, entry: legacyClauseWide }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [legacyClauseWide],
        sourceTextsAtBase: new Map(),
      }),
    }).invalid;

    const readingWithoutBase = parseExceptionEntries({
      entries: [{ place: at0, entry: legacyClauseWide }],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: NOTHING_AT_BASE,
    });

    expect(reading).toEqual([]);
    expect(readingWithoutBase).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "why-chain-refused",
            judged: "as-new-or-edited",
            faults: [{ kind: "root-evidence-missing" }, { kind: "readback-missing" }],
          },
        },
      ],
    });
  });

  it("refuses a chain that adds only rootCheck, naming readback as its missing partner", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const at0 = createPlace({ file: recordsFile.value, index: 0 });

    const reading = parseExceptionEntries({
      entries: [
        {
          place: at0,
          entry: {
            ...FILE_CARVE_OUT,
            whyChain: { ...LEGACY_WHY_CHAIN, rootCheck: VERSION_ONE_CAUSAL_WHY_CHAIN.rootCheck },
          },
        },
      ],
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [LEGACY_CARVE_OUT],
        sourceTextsAtBase: new Map(),
      }),
    });

    expect(reading).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "why-chain-refused",
            judged: "as-stated",
            faults: [{ kind: "readback-missing" }],
          },
        },
      ],
    });
  });
});

describe("legacyChainsIn reports whether any entry holds a chain without rootCheck and readback", () => {
  it.each([
    { label: "a legacy chain", entries: [LOCATION, LEGACY_CARVE_OUT], presence: "present" },
    {
      label: "only causal chains and imports",
      entries: [LOCATION, FILE_CARVE_OUT, CLAUSE_WIDE],
      presence: "absent",
    },
    { label: "no entries", entries: [], presence: "absent" },
  ])("reads $label as $presence", ({ entries, presence }) => {
    const read = legacyChainsIn({ entries });

    expect(read).toBe(presence);
  });
});

const AUDIT = "walker" as const;

const createImportedExceptionRecord = (request: {
  readonly classSyntax: ClauseAddress;
  readonly file: RepoPath;
}): ExceptionRecord => ({
  kind: "file-carve-out",
  clause: request.classSyntax,
  mechanism: AUDIT,
  file: request.file,
  reason: IMPORTED_CARVE_OUT.reason,
  provenance: IMPORTED_CARVE_OUT.provenance,
});

describe("recordImportOf names the provenance source of an imported record, and of no other", () => {
  it.each([
    {
      label: "an imported file carve-out",
      file: "src/legacy.ts",
      createRecord: createImportedExceptionRecord,
      recordImport: { imported: "yes", source: IMPORTED_CARVE_OUT.provenance.source },
    },
    {
      label: "a chained record that also gives provenance",
      file: "src/legacy.ts",
      createRecord: (request: {
        readonly classSyntax: ClauseAddress;
        readonly file: RepoPath;
      }): ExceptionRecord => ({
        ...createImportedExceptionRecord(request),
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
      }),
      recordImport: { imported: "no" },
    },
    {
      label: "a reason-only record",
      file: "src/factory.ts",
      createRecord: (request: {
        readonly classSyntax: ClauseAddress;
        readonly file: RepoPath;
      }): ExceptionRecord => ({
        kind: "authorised-location",
        clause: request.classSyntax,
        mechanism: AUDIT,
        file: request.file,
        reason: REASONED_LOCATION.reason,
      }),
      recordImport: { imported: "no" },
    },
  ] as const)("reads $label", ({ file, createRecord, recordImport }) => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const path = createRepoPath(file);
    assert(path.outcome === "ok");
    const record = createRecord({ classSyntax: classSyntax.value, file: path.value });

    const read = recordImportOf({ record });

    expect(read).toEqual(recordImport);
  });

  it("reads a clause-wide carve-out", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const record: ExceptionRecord = {
      kind: "clause-wide-carve-out",
      clause: classSyntax.value,
      mechanism: AUDIT,
      reason: CLAUSE_WIDE.reason,
      whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
    };

    const read = recordImportOf({ record });

    expect(read).toEqual({ imported: "no" });
  });
});

describe("parseExceptionEntries over the entries of a discipline-exceptions.json text placed in that file", () => {
  it("reads the entries of a discipline-exceptions.json text as records, placing each invalid one by its position in that file", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const singleFile = createRepoPath("discipline-exceptions.json");
    assert(singleFile.outcome === "ok");
    const singleFileText = `{
  "version": 1,
  "exceptions": [
    {
      "kind": "authorised-location",
      "provenance": { "kind": "existing-authorisation", "source": "fictional unit fixture exception-records.test.ts#SINGLE_FILE_TEXT; not historical authorisation" },
      "clause": "CD-14#class-syntax",
      "file": "src/factory.ts",
      "reason": "the wrapping factory for the library"
    },
    {
      "kind": "file-carve-out",
      "clause": "CD-99#other",
      "file": "src/legacy.ts",
      "reason": "legacy class awaiting paydown"
    }
  ]
}`;
    const entries = mapEntriesToSingleFilePlaces({
      entries: mapTextToExceptionEntries({ text: singleFileText }),
      file: singleFile.value,
    });

    const reading = parseExceptionEntries({
      entries,
      selection: createSelection({ classSyntax: classSyntax.value, noTmpFiles: noTmpFiles.value }),
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(reading).toEqual({
      records: [
        {
          kind: "authorised-location",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/factory.ts",
          reason: LOCATION.reason,
          provenance: {
            kind: "existing-authorisation",
            source:
              "fictional unit fixture exception-records.test.ts#SINGLE_FILE_TEXT; not historical authorisation",
          },
        },
      ],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 1 },
          problem: {
            kind: "clause-not-selected",
            clause: { ruleSet: "hone", discipline: "CD-99", clause: "other" },
          },
        },
      ],
    });
  });
});

describe("mapEntriesToSingleFilePlaces", () => {
  it("places each entry in the single records file it is handed, at its position", () => {
    const singleFile = createRepoPath("config/exceptions.json");
    assert(singleFile.outcome === "ok");

    const placed = mapEntriesToSingleFilePlaces({
      entries: [LOCATION, FILE_CARVE_OUT],
      file: singleFile.value,
    });

    expect(placed).toEqual([
      {
        place: { layout: "single-file", file: "config/exceptions.json", index: 0 },
        entry: LOCATION,
      },
      {
        place: { layout: "single-file", file: "config/exceptions.json", index: 1 },
        entry: FILE_CARVE_OUT,
      },
    ]);
  });
});
