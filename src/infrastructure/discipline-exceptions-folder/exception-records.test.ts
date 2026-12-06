import { assert, describe, expect, it } from "vitest";

import {
  authorisationStandingOf,
  type ExceptionBaseline,
  UNMEASURED_EXCEPTION_BASELINE,
} from "../../domain/records/discipline-exceptions/exception-baseline.ts";
import {
  type ImportEvidence,
  legacyChainsIn,
  type PlacedEntry,
  recordImportOf,
  type StructuralExceptionEntry,
} from "../../domain/records/discipline-exceptions/exception-entry.ts";
import type { ExceptionRecord } from "../../domain/records/discipline-exceptions/exception-record.ts";
import type {
  LegacyWhyChain,
  VersionOneWhyChain,
} from "../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import type { RenamedPaths } from "../../domain/repository/renamed-path.ts";
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../domain/rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../domain/rule-set/rule-set-name-of.ts";
import type { Selection } from "../../domain/settings/selection/selection.ts";
import {
  exceptionEntriesOfDocument,
  exceptionEntriesOfText,
  mapEntriesToSingleFilePlaces,
  parseExceptionEntries,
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

const RECORDS_FILE = repoPathOf("discipline-exceptions.json");

const SELECTION: Selection = {
  selected: [
    {
      address: {
        ruleSet: TOOL_RULE_SET,
        discipline: disciplineIdOf("CD-14"),
        clause: clauseIdOf("class-syntax"),
      },
      mechanism: "walker",
      exceptions: "allowed",
    },
    {
      address: {
        ruleSet: { name: ruleSetNameOf("team") },
        discipline: disciplineIdOf("TM-1"),
        clause: clauseIdOf("no-tmp-files"),
      },
      mechanism: "eslint",
      exceptions: "allowed",
    },
  ],
  uncovered: [],
  notAdopted: [],
  notRun: [],
  editions: [],
};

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

const AT_0 = { layout: "single-file", file: RECORDS_FILE, index: 0 } as const;

const AT_1 = { layout: "single-file", file: RECORDS_FILE, index: 1 } as const;

const AT_2 = { layout: "single-file", file: RECORDS_FILE, index: 2 } as const;

const AT_3 = { layout: "single-file", file: RECORDS_FILE, index: 3 } as const;

const AT_4 = { layout: "single-file", file: RECORDS_FILE, index: 4 } as const;

const AT_5 = { layout: "single-file", file: RECORDS_FILE, index: 5 } as const;

const AT_6 = { layout: "single-file", file: RECORDS_FILE, index: 6 } as const;

const AT_7 = { layout: "single-file", file: RECORDS_FILE, index: 7 } as const;

const AT_8 = { layout: "single-file", file: RECORDS_FILE, index: 8 } as const;

const AT_9 = { layout: "single-file", file: RECORDS_FILE, index: 9 } as const;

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
    const reading = parseExceptionEntries({
      entries: [{ place: AT_0, entry }],
      selection: SELECTION,
      fileExceptionWhyChains: "optional",
      baseline,
    });
    const [record] = reading.records;
    assert.isDefined(record, "the parse accepts the record");
    expect({
      invalid: reading.invalid,
      standing: authorisationStandingOf({ record, baseline }),
    }).toEqual({ invalid: [], standing });
  });
});

describe("parseExceptionEntries records", () => {
  it("parses an authorised location with the mechanism copied from the selection", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: LOCATION }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toEqual({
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
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: FILE_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toEqual({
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
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: CLAUSE_WIDE }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toEqual({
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
    const carveOut = { ...FILE_CARVE_OUT, file: "src/factory.ts" };

    expect(
      parseExceptionEntries({
        entries: [
          { place: AT_0, entry: LOCATION },
          { place: AT_1, entry: carveOut },
        ],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: UNMEASURED_EXCEPTION_BASELINE,
      }).invalid,
    ).toEqual([]);
  });

  it("keeps two entries of the same kind and clause for different files as two records", () => {
    const other = { ...LOCATION, file: "src/other-factory.ts" };

    expect(
      parseExceptionEntries({
        entries: [
          { place: AT_0, entry: LOCATION },
          { place: AT_1, entry: other },
        ],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: UNMEASURED_EXCEPTION_BASELINE,
      }).records,
    ).toHaveLength(2);
  });
});

describe("parseExceptionEntries invalid records", () => {
  it("is clause-unparseable for a clause that is not a clause address", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: { ...LOCATION, clause: "CD-14 class-syntax" } }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "clause-unparseable", detail: expect.stringMatching(/.+/) },
        },
      ],
    });
  });

  it("is clause-not-selected for a clause the selection does not hold", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: { ...LOCATION, clause: "CD-14#abstract-syntax" } }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toEqual({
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
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: { ...LOCATION, clause: "CD-14#abstract-syntax" } }],
      selection: {
        ...SELECTION,
        notRun: [
          {
            ruleSet: TOOL_RULE_SET,
            discipline: disciplineIdOf("CD-14"),
            clause: clauseIdOf("abstract-syntax"),
          },
        ],
      },
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toEqual({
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
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: { ...LOCATION, clause: "CD-14#abstract-syntax" } }],
      selection: {
        ...SELECTION,
        notAdopted: [
          {
            ruleSet: TOOL_RULE_SET,
            discipline: disciplineIdOf("CD-14"),
            clause: clauseIdOf("abstract-syntax"),
          },
        ],
      },
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toEqual({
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
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: { ...LOCATION, file: "../factory.ts" } }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toEqual({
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
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: { ...FILE_CARVE_OUT, whyChain: SHORT_CHAIN } }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "why-chain-refused", detail: expect.stringMatching(/.+/) },
        },
      ],
    });
  });

  it("is why-chain-refused for a clause-wide carve-out whose chain is refused", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: { ...CLAUSE_WIDE, whyChain: "because" } }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "why-chain-refused" },
        },
      ],
    });
  });

  it("is a duplicate of the earlier valid entry with the same kind, clause and file", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [
        { place: AT_0, entry: LOCATION },
        { place: AT_1, entry: { ...LOCATION, reason: "said again" } },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toMatchObject({
      records: [{ kind: "authorised-location", file: "src/factory.ts", reason: LOCATION.reason }],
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
    expect(
      parseExceptionEntries({
        entries: [
          { place: AT_0, entry: LOCATION },
          { place: AT_1, entry: { ...LOCATION, clause: "hone/CD-14#class-syntax" } },
        ],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: UNMEASURED_EXCEPTION_BASELINE,
      }).invalid,
    ).toEqual([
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
    expect(
      parseExceptionEntries({
        entries: [{ place: AT_0, entry: { ...LOCATION, clause: "hone/CD-14#class-syntax" } }],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: UNMEASURED_EXCEPTION_BASELINE,
      }).records,
    ).toMatchObject([{ clause: CLASS_SYNTAX }]);
  });

  it("is a duplicate of an earlier clause-wide carve-out for the same clause", () => {
    expect(
      parseExceptionEntries({
        entries: [
          { place: AT_0, entry: CLAUSE_WIDE },
          { place: AT_1, entry: CLAUSE_WIDE },
        ],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: UNMEASURED_EXCEPTION_BASELINE,
      }).invalid,
    ).toEqual([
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
    const exceptionEntries = parseExceptionEntries({
      entries: [
        { place: AT_0, entry: { ...FILE_CARVE_OUT, whyChain: SHORT_CHAIN } },
        { place: AT_1, entry: FILE_CARVE_OUT },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toMatchObject({
      records: [{ kind: "file-carve-out", file: "src/legacy.ts" }],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "why-chain-refused" },
        },
      ],
    });
  });

  it("gives each invalid entry its position in the entries", () => {
    expect(
      parseExceptionEntries({
        entries: [
          { place: AT_0, entry: LOCATION },
          { place: AT_1, entry: FILE_CARVE_OUT },
          { place: AT_2, entry: { ...LOCATION, file: "/abs/factory.ts" } },
        ],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: UNMEASURED_EXCEPTION_BASELINE,
      }).invalid,
    ).toEqual([
      {
        place: { layout: "single-file", file: "discipline-exceptions.json", index: 2 },
        problem: { kind: "file-not-repo-path", file: "/abs/factory.ts" },
      },
    ]);
  });
});

describe("canonical exception evidence", () => {
  it.each<{
    readonly name: string;
    readonly entry: StructuralExceptionEntry;
    readonly record: ExceptionRecord;
  }>([
    {
      name: "an authorisation with only a why chain",
      entry: { ...FICTIONAL_LOCATION_INPUT, whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN },
      record: {
        kind: "authorised-location",
        clause: CLASS_SYNTAX_ADDRESS,
        mechanism: "walker",
        file: repoPathOf(FICTIONAL_LOCATION_INPUT.file),
        reason: FICTIONAL_LOCATION_INPUT.reason,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
      },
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
      record: {
        kind: "authorised-location",
        clause: CLASS_SYNTAX_ADDRESS,
        mechanism: "walker",
        file: repoPathOf(FICTIONAL_LOCATION_INPUT.file),
        reason: FICTIONAL_LOCATION_INPUT.reason,
        provenance: {
          kind: "existing-authorisation",
          source: FICTIONAL_AUTHORISATION_PROVENANCE.source,
        },
      },
    },
    {
      name: "an authorisation with both",
      entry: {
        ...FICTIONAL_LOCATION_INPUT,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        provenance: FICTIONAL_AUTHORISATION_PROVENANCE,
      },
      record: {
        kind: "authorised-location",
        clause: CLASS_SYNTAX_ADDRESS,
        mechanism: "walker",
        file: repoPathOf(FICTIONAL_LOCATION_INPUT.file),
        reason: FICTIONAL_LOCATION_INPUT.reason,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        provenance: FICTIONAL_AUTHORISATION_PROVENANCE,
      },
    },
    {
      name: "file debt with only a why chain",
      entry: FILE_CARVE_OUT,
      record: {
        kind: "file-carve-out",
        clause: CLASS_SYNTAX_ADDRESS,
        mechanism: "walker",
        file: repoPathOf("src/legacy.ts"),
        reason: FILE_CARVE_OUT.reason,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
      },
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
      record: {
        kind: "file-carve-out",
        clause: CLASS_SYNTAX_ADDRESS,
        mechanism: "walker",
        file: repoPathOf("src/legacy.ts"),
        reason: FILE_CARVE_OUT.reason,
        provenance: FICTIONAL_DEBT_PROVENANCE,
      },
    },
    {
      name: "file debt with both",
      entry: { ...FILE_CARVE_OUT, provenance: FICTIONAL_DEBT_PROVENANCE },
      record: {
        kind: "file-carve-out",
        clause: CLASS_SYNTAX_ADDRESS,
        mechanism: "walker",
        file: repoPathOf("src/legacy.ts"),
        reason: FILE_CARVE_OUT.reason,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        provenance: FICTIONAL_DEBT_PROVENANCE,
      },
    },
  ])("preserves the evidence of $name", ({ entry, record }) => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toEqual({ records: [record], invalid: [] });
  });

  it("refuses authorisation with neither evidence form at its original index, and holds file debt with neither as debt", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [
        { place: AT_0, entry: FICTIONAL_LOCATION_INPUT },
        {
          place: AT_1,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: FILE_CARVE_OUT.reason,
          },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toEqual({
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
          problem: { kind: "evidence-refused", detail: expect.any(String) },
        },
      ],
    });
  });

  it.each<{
    readonly name: string;
    readonly entry: StructuralExceptionEntry;
    readonly refused: "why-chain-refused" | "evidence-refused";
  }>([
    {
      name: "an authorisation whose short why chain sits beside provenance",
      entry: {
        ...FICTIONAL_LOCATION_INPUT,
        whyChain: SHORT_CHAIN,
        provenance: FICTIONAL_AUTHORISATION_PROVENANCE,
      },
      refused: "why-chain-refused",
    },
    {
      name: "an authorisation whose provenance source is blank",
      entry: {
        ...FICTIONAL_LOCATION_INPUT,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        provenance: { ...FICTIONAL_AUTHORISATION_PROVENANCE, source: " \t " },
      },
      refused: "evidence-refused",
    },
    {
      name: "an authorisation whose provenance decision is blank",
      entry: {
        ...FICTIONAL_LOCATION_INPUT,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        provenance: { ...FICTIONAL_AUTHORISATION_PROVENANCE, decision: " \n " },
      },
      refused: "evidence-refused",
    },
    {
      name: "an authorisation whose provenance has a field it does not know",
      entry: {
        ...FICTIONAL_LOCATION_INPUT,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
        provenance: { ...FICTIONAL_AUTHORISATION_PROVENANCE, permission: "extra field" },
      },
      refused: "evidence-refused",
    },
    {
      name: "file debt whose short why chain sits beside provenance",
      entry: { ...FILE_CARVE_OUT, whyChain: SHORT_CHAIN, provenance: FICTIONAL_DEBT_PROVENANCE },
      refused: "why-chain-refused",
    },
    {
      name: "file debt carrying an authorisation's provenance",
      entry: { ...FILE_CARVE_OUT, provenance: FICTIONAL_AUTHORISATION_PROVENANCE },
      refused: "evidence-refused",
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
      refused: "evidence-refused",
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
      refused: "evidence-refused",
    },
    {
      name: "an authorisation carrying debt's provenance",
      entry: { ...FICTIONAL_LOCATION_INPUT, provenance: FICTIONAL_DEBT_PROVENANCE },
      refused: "evidence-refused",
    },
  ])("refuses $name, holding no record", ({ entry, refused }) => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: refused, detail: expect.any(String) },
        },
      ],
    });
  });

  it("refuses a later authorisation of the same identity as a duplicate of the first valid one, whatever its evidence", () => {
    expect(
      parseExceptionEntries({
        entries: [
          { place: AT_0, entry: FICTIONAL_LOCATION_INPUT },
          {
            place: AT_1,
            entry: { ...FICTIONAL_LOCATION_INPUT, provenance: FICTIONAL_AUTHORISATION_PROVENANCE },
          },
          {
            place: AT_2,
            entry: {
              ...FICTIONAL_LOCATION_INPUT,
              whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
              provenance: FICTIONAL_AUTHORISATION_PROVENANCE,
            },
          },
        ],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: UNMEASURED_EXCEPTION_BASELINE,
      }).invalid,
    ).toEqual([
      {
        place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
        problem: { kind: "evidence-refused", detail: expect.any(String) },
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
    expect(
      parseExceptionEntries({
        entries: [
          {
            place: AT_0,
            entry: {
              kind: "file-carve-out",
              clause: "CD-14#class-syntax",
              file: FICTIONAL_LOCATION_INPUT.file,
              reason: FILE_CARVE_OUT.reason,
              provenance: FICTIONAL_DEBT_PROVENANCE,
            },
          },
          {
            place: AT_1,
            entry: {
              ...FILE_CARVE_OUT,
              file: FICTIONAL_LOCATION_INPUT.file,
              provenance: FICTIONAL_DEBT_PROVENANCE,
            },
          },
        ],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: UNMEASURED_EXCEPTION_BASELINE,
      }).invalid,
    ).toEqual([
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
    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: { ...FICTIONAL_LOCATION_INPUT, provenance: FICTIONAL_AUTHORISATION_PROVENANCE },
        },
        {
          place: AT_1,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: FICTIONAL_LOCATION_INPUT.file,
            reason: FILE_CARVE_OUT.reason,
            provenance: FICTIONAL_DEBT_PROVENANCE,
          },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toEqual({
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
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: entry }],
      selection: {
        selected: [
          {
            address: {
              ruleSet: TOOL_RULE_SET,
              discipline: disciplineIdOf("CD-1"),
              clause: clauseIdOf("any-cast"),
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

    expect(exceptionEntries).toEqual({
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

const IMPORT_SOURCE = repoPathOf(".constitution-carve-outs/cd-14.json");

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
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: IMPORTED_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [IMPORTED_CARVE_OUT],
        sourceTextsAtBase: new Map(),
      }),
    });

    expect(exceptionEntries).toEqual({ records: [IMPORTED_RECORD], invalid: [] });
  });

  it("accepts an imported record without a why-chain when its provenance source lists the file at base", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: IMPORTED_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [],
        sourceTextsAtBase: new Map([
          [IMPORT_SOURCE, '[{ "files": ["src/legacy.ts"], "reason": "inherited" }]'],
        ]),
      }),
    });

    expect(exceptionEntries).toEqual({ records: [IMPORTED_RECORD], invalid: [] });
  });

  it("refuses a new record without a why-chain whose provenance source is not at base", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: IMPORTED_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: NOTHING_AT_BASE,
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "import-unverified" },
        },
      ],
    });
  });

  it.each([
    {
      entry: IMPORTED_CARVE_OUT,
      way: "give it a whyChain, or remove its provenance to keep it as debt",
    },
    { entry: LOCATION, way: "give it a whyChain" },
  ])("names the way out for an unverified $entry.kind import", ({ entry, way }) => {
    expect(
      parseExceptionEntries({
        entries: [{ place: AT_0, entry }],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: NOTHING_AT_BASE,
      }).invalid,
    ).toEqual([
      {
        place: AT_0,
        problem: {
          kind: "import-unverified",
          detail: expect.stringMatching(new RegExp(`: ${way}$`)),
        },
      },
    ]);
  });

  it("refuses a new record without a why-chain whose provenance source at base does not list the file", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: IMPORTED_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [],
        sourceTextsAtBase: new Map([[IMPORT_SOURCE, '[{ "files": ["src/other.ts"] }]']]),
      }),
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "import-unverified" },
        },
      ],
    });
  });

  it("refuses an imported record edited since base until it carries a why-chain", () => {
    const baseline = baselineHolding({
      entriesAtBase: [IMPORTED_CARVE_OUT],
      sourceTextsAtBase: new Map(),
    });
    const edited = { ...IMPORTED_CARVE_OUT, reason: "legacy class, now partly paid down" };

    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: edited }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline,
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "import-unverified" },
        },
      ],
    });
    expect(
      parseExceptionEntries({
        entries: [{ place: AT_0, entry: { ...edited, whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN } }],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline,
      }).invalid,
    ).toEqual([]);
  });

  it("refuses a new record whose provenance source mentions the file outside any entry's files", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: IMPORTED_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [],
        sourceTextsAtBase: new Map([
          [
            IMPORT_SOURCE,
            '[{ "files": ["src/other.ts"], "reason": "src/legacy.ts was paid down" }]',
          ],
        ]),
      }),
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "import-unverified" },
        },
      ],
    });
  });

  it("refuses a new record whose provenance source entry index lists a different file", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: {
            ...IMPORTED_CARVE_OUT,
            provenance: { ...IMPORTED_CARVE_OUT.provenance, source: `${IMPORT_SOURCE}#1` },
          },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [],
        sourceTextsAtBase: new Map([
          [IMPORT_SOURCE, '[{ "files": ["src/legacy.ts"] }, { "files": ["src/other.ts"] }]'],
        ]),
      }),
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "import-unverified" },
        },
      ],
    });
  });

  it("refuses a new record whose provenance source belongs to a different discipline", () => {
    const otherDisciplineSource = repoPathOf(".constitution-carve-outs/cd-15.json");

    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: {
            ...IMPORTED_CARVE_OUT,
            provenance: {
              ...IMPORTED_CARVE_OUT.provenance,
              source: `${otherDisciplineSource}#0`,
            },
          },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [],
        sourceTextsAtBase: new Map([[otherDisciplineSource, '[{ "files": ["src/legacy.ts"] }]']]),
      }),
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "import-unverified" },
        },
      ],
    });
  });

  it("refuses a carve-out imported from an authorised-locations source", () => {
    const authorisationSource = repoPathOf(".constitution-authorised-locations/cd-14.json");

    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: {
            ...IMPORTED_CARVE_OUT,
            provenance: { ...IMPORTED_CARVE_OUT.provenance, source: `${authorisationSource}#0` },
          },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [],
        sourceTextsAtBase: new Map([[authorisationSource, '[{ "files": ["src/legacy.ts"] }]']]),
      }),
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "import-unverified" },
        },
      ],
    });
  });

  it("refuses an imported record edited since base even while its provenance source still lists the file", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: { ...IMPORTED_CARVE_OUT, reason: "legacy class, now partly paid down" },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [IMPORTED_CARVE_OUT],
        sourceTextsAtBase: new Map([[IMPORT_SOURCE, '[{ "files": ["src/legacy.ts"] }]']]),
      }),
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "import-unverified" },
        },
      ],
    });
  });

  it("refuses an import for a clause whose discipline refuses exceptions", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: { ...IMPORTED_CARVE_OUT, clause: "CD-1#any-cast" } }],
      selection: {
        selected: [
          {
            address: {
              ruleSet: TOOL_RULE_SET,
              discipline: disciplineIdOf("CD-1"),
              clause: clauseIdOf("any-cast"),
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

    expect(exceptionEntries).toEqual({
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
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: IMPORTED_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toEqual({ records: [IMPORTED_RECORD], invalid: [] });
  });
});

const MOVED_LEGACY_FILE = repoPathOf("src/moved/legacy.ts");

const LEGACY_FILE_AT_BASE = repoPathOf("src/legacy.ts");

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

const MOVED_IMPORTED_LOCATION = {
  kind: "authorised-location",
  clause: "CD-14#class-syntax",
  file: "src/moved/legacy.ts",
  reason: "the wrapping factory for the library",
  provenance: {
    kind: "existing-authorisation",
    source: ".constitution-authorised-locations/cd-14.json#0",
  },
} as const;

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

const LEGACY_FILE_MOVED: RenamedPaths = new Map([
  [MOVED_LEGACY_FILE, { basePath: LEGACY_FILE_AT_BASE, content: "edited" }],
]);

describe("parseExceptionEntries follows a file renamed since the base revision", () => {
  it("accepts an imported carve-out the base holds unchanged at the file's old path", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: MOVED_IMPORTED_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [IMPORTED_CARVE_OUT],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: LEGACY_FILE_MOVED,
      },
    });

    expect(exceptionEntries).toEqual({ records: [MOVED_IMPORTED_RECORD], invalid: [] });
  });

  it("accepts a new imported carve-out whose provenance source at base lists the file's old path", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: MOVED_IMPORTED_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [],
        sourceTextsAtBase: new Map([
          [repoPathOf(".constitution-carve-outs/cd-14.json"), '[{ "files": ["src/legacy.ts"] }]'],
        ]),
        basePathOfRenamed: LEGACY_FILE_MOVED,
      },
    });

    expect(exceptionEntries).toEqual({ records: [MOVED_IMPORTED_RECORD], invalid: [] });
  });

  it("accepts a new imported authorised location whose provenance source at base lists the file's old path", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: MOVED_IMPORTED_LOCATION }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [],
        sourceTextsAtBase: new Map([
          [
            repoPathOf(".constitution-authorised-locations/cd-14.json"),
            '[{ "files": ["src/legacy.ts"] }]',
          ],
        ]),
        basePathOfRenamed: LEGACY_FILE_MOVED,
      },
    });

    expect(exceptionEntries).toEqual({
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
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: MOVED_LEGACY_CHAIN_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [LEGACY_CHAIN_CARVE_OUT_AT_BASE],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: LEGACY_FILE_MOVED,
      },
    });

    expect(exceptionEntries).toEqual({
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
    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: { ...MOVED_IMPORTED_CARVE_OUT, reason: "legacy class, now partly paid down" },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [IMPORTED_CARVE_OUT],
        sourceTextsAtBase: new Map([
          [repoPathOf(".constitution-carve-outs/cd-14.json"), '[{ "files": ["src/legacy.ts"] }]'],
        ]),
        basePathOfRenamed: LEGACY_FILE_MOVED,
      },
    });

    expect(exceptionEntries).toEqual({
      records: [],
      invalid: [
        {
          place: AT_0,
          problem: {
            kind: "import-unverified",
            detail:
              "the imported record was edited since the base revision: give it a whyChain, or remove its provenance to keep it as debt",
          },
        },
      ],
    });
  });

  it("refuses a legacy chain whose file moved and whose reason was also edited", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: {
            ...MOVED_LEGACY_CHAIN_CARVE_OUT,
            reason: "legacy class, now partly paid down",
          },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [LEGACY_CHAIN_CARVE_OUT_AT_BASE],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: LEGACY_FILE_MOVED,
      },
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: AT_0,
          problem: {
            kind: "why-chain-refused",
            detail: expect.stringContaining("docs/why-chain-contract.md"),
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
      const exceptionEntries = parseExceptionEntries({
        entries: [{ place: AT_0, entry: MOVED_IMPORTED_CARVE_OUT }],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: {
          measured: "yes",
          entriesAtBase: [],
          sourceTextsAtBase: new Map([
            [repoPathOf(".constitution-carve-outs/cd-14.json"), listing],
          ]),
          basePathOfRenamed: LEGACY_FILE_MOVED,
        },
      });

      expect(exceptionEntries).toEqual({
        records: [],
        invalid: [
          {
            place: AT_0,
            problem: {
              kind: "import-unverified",
              detail:
                "the record is new since the base revision, and its provenance source .constitution-carve-outs/cd-14.json#0 is not an entry at the base revision listing src/legacy.ts under .constitution-carve-outs/cd-14.json: give it a whyChain, or remove its provenance to keep it as debt",
            },
          },
        ],
      });
    },
  );

  it("accepts a moved record whose reason names another renamed file, repointed to its new path", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/moved/legacy.ts",
            reason: "paid down once tools/install-proof.ts stops importing it",
            provenance: {
              kind: "inherited-debt",
              source: ".constitution-carve-outs/cd-14.json#0",
              decision: "fictional migration fixture; not a live debt decision",
            },
          },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [
          {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "paid down once scripts/install-proof.ts stops importing it",
            provenance: {
              kind: "inherited-debt",
              source: ".constitution-carve-outs/cd-14.json#0",
              decision: "fictional migration fixture; not a live debt decision",
            },
          },
        ],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: new Map([
          [
            repoPathOf("src/moved/legacy.ts"),
            { basePath: repoPathOf("src/legacy.ts"), content: "edited" },
          ],
          [
            repoPathOf("tools/install-proof.ts"),
            { basePath: repoPathOf("scripts/install-proof.ts"), content: "edited" },
          ],
        ]),
      },
    });

    expect(exceptionEntries).toEqual({
      records: [
        {
          kind: "file-carve-out",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/moved/legacy.ts",
          reason: "paid down once tools/install-proof.ts stops importing it",
          provenance: {
            kind: "inherited-debt",
            source: ".constitution-carve-outs/cd-14.json#0",
            decision: "fictional migration fixture; not a live debt decision",
          },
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
    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/moved/legacy.ts",
            reason,
            provenance: {
              kind: "inherited-debt",
              source: ".constitution-carve-outs/cd-14.json#0",
              decision: "fictional migration fixture; not a live debt decision",
            },
          },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [
          {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: baseReason,
            provenance: {
              kind: "inherited-debt",
              source: ".constitution-carve-outs/cd-14.json#0",
              decision: "fictional migration fixture; not a live debt decision",
            },
          },
        ],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: new Map([
          [
            repoPathOf("src/moved/legacy.ts"),
            { basePath: repoPathOf("src/legacy.ts"), content: "edited" },
          ],
          [
            repoPathOf("tools/install-proof.ts"),
            { basePath: repoPathOf("scripts/install-proof.ts"), content: "edited" },
          ],
        ]),
      },
    });

    expect(exceptionEntries).toEqual({
      records: [],
      invalid: [
        {
          place: AT_0,
          problem: {
            kind: "import-unverified",
            detail:
              "the imported record was edited since the base revision: give it a whyChain, or remove its provenance to keep it as debt",
          },
        },
      ],
    });
  });

  it("accepts a record left as the base holds it, though git renamed the file it names", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "legacy class awaiting paydown",
            provenance: {
              kind: "inherited-debt",
              source: ".constitution-carve-outs/cd-14.json#0",
              decision: "fictional migration fixture; not a live debt decision",
            },
          },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [
          {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "legacy class awaiting paydown",
            provenance: {
              kind: "inherited-debt",
              source: ".constitution-carve-outs/cd-14.json#0",
              decision: "fictional migration fixture; not a live debt decision",
            },
          },
        ],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: new Map([
          [
            repoPathOf("src/moved/legacy.ts"),
            { basePath: repoPathOf("src/legacy.ts"), content: "edited" },
          ],
        ]),
      },
    });

    expect(exceptionEntries).toEqual({
      records: [
        {
          kind: "file-carve-out",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/legacy.ts",
          reason: "legacy class awaiting paydown",
          provenance: {
            kind: "inherited-debt",
            source: ".constitution-carve-outs/cd-14.json#0",
            decision: "fictional migration fixture; not a live debt decision",
          },
        },
      ],
      invalid: [],
    });
  });

  it("accepts a legacy chain for an unmoved file, left as the base holds it, whose reason names a renamed file", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/other.ts",
            reason: "held until src/legacy.ts is paid down",
            whyChain: LEGACY_WHY_CHAIN,
          },
        },
      ],
      selection: SELECTION,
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
          [
            repoPathOf("src/moved/legacy.ts"),
            { basePath: repoPathOf("src/legacy.ts"), content: "edited" },
          ],
        ]),
      },
    });

    expect(exceptionEntries).toEqual({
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
    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "legacy class, now partly paid down",
            provenance: {
              kind: "inherited-debt",
              source: ".constitution-carve-outs/cd-14.json#0",
              decision: "fictional migration fixture; not a live debt decision",
            },
          },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [
          {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "legacy class awaiting paydown",
            provenance: {
              kind: "inherited-debt",
              source: ".constitution-carve-outs/cd-14.json#0",
              decision: "fictional migration fixture; not a live debt decision",
            },
          },
        ],
        sourceTextsAtBase: new Map([
          [repoPathOf(".constitution-carve-outs/cd-14.json"), '[{ "files": ["src/legacy.ts"] }]'],
        ]),
        basePathOfRenamed: new Map([
          [
            repoPathOf("src/moved/legacy.ts"),
            { basePath: repoPathOf("src/legacy.ts"), content: "edited" },
          ],
        ]),
      },
    });

    expect(exceptionEntries).toEqual({
      records: [],
      invalid: [
        {
          place: AT_0,
          problem: {
            kind: "import-unverified",
            detail:
              "the imported record was edited since the base revision: give it a whyChain, or remove its provenance to keep it as debt",
          },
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
      const exceptionEntries = parseExceptionEntries({
        entries: [
          {
            place: AT_0,
            entry: {
              kind: "file-carve-out",
              clause: "CD-14#class-syntax",
              file: "src/legacy.ts",
              reason,
              provenance: {
                kind: "inherited-debt",
                source: ".constitution-carve-outs/cd-14.json#0",
                decision: "fictional migration fixture; not a live debt decision",
              },
            },
          },
        ],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: {
          measured: "yes",
          entriesAtBase: [
            {
              kind: "file-carve-out",
              clause: "CD-14#class-syntax",
              file: "src/legacy.ts",
              reason: baseReason,
              provenance: {
                kind: "inherited-debt",
                source: ".constitution-carve-outs/cd-14.json#0",
                decision: "fictional migration fixture; not a live debt decision",
              },
            },
          ],
          sourceTextsAtBase: new Map(),
          basePathOfRenamed: new Map([
            [repoPathOf("y/a.ts"), { basePath: repoPathOf("x/a.ts"), content: "edited" }],
          ]),
        },
      });

      expect(exceptionEntries).toEqual({
        records: [],
        invalid: [
          {
            place: AT_0,
            problem: {
              kind: "import-unverified",
              detail:
                "the imported record was edited since the base revision: give it a whyChain, or remove its provenance to keep it as debt",
            },
          },
        ],
      });
    },
  );

  it("accepts a record whose reason repoints a renamed path that ends a sentence", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "held until it stops importing y/a.ts.",
            provenance: {
              kind: "inherited-debt",
              source: ".constitution-carve-outs/cd-14.json#0",
              decision: "fictional migration fixture; not a live debt decision",
            },
          },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [
          {
            kind: "file-carve-out",
            clause: "CD-14#class-syntax",
            file: "src/legacy.ts",
            reason: "held until it stops importing x/a.ts.",
            provenance: {
              kind: "inherited-debt",
              source: ".constitution-carve-outs/cd-14.json#0",
              decision: "fictional migration fixture; not a live debt decision",
            },
          },
        ],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: new Map([
          [repoPathOf("y/a.ts"), { basePath: repoPathOf("x/a.ts"), content: "edited" }],
        ]),
      },
    });

    expect(exceptionEntries).toEqual({
      records: [
        {
          kind: "file-carve-out",
          clause: CLASS_SYNTAX,
          mechanism: "walker",
          file: "src/legacy.ts",
          reason: "held until it stops importing y/a.ts.",
          provenance: {
            kind: "inherited-debt",
            source: ".constitution-carve-outs/cd-14.json#0",
            decision: "fictional migration fixture; not a live debt decision",
          },
        },
      ],
      invalid: [],
    });
  });

  it("judges a record whose file was not renamed by its own path, whatever else moved", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: IMPORTED_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [],
        sourceTextsAtBase: new Map([
          [repoPathOf(".constitution-carve-outs/cd-14.json"), '[{ "files": ["src/legacy.ts"] }]'],
        ]),
        basePathOfRenamed: new Map([
          [
            repoPathOf("src/moved/other.ts"),
            { basePath: repoPathOf("src/other.ts"), content: "edited" },
          ],
        ]),
      },
    });

    expect(exceptionEntries).toEqual({ records: [IMPORTED_RECORD], invalid: [] });
  });

  it("refuses a record at a new path that git did not see renamed, though the provenance source lists another path", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: MOVED_IMPORTED_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: {
        measured: "yes",
        entriesAtBase: [IMPORTED_CARVE_OUT],
        sourceTextsAtBase: new Map([
          [repoPathOf(".constitution-carve-outs/cd-14.json"), '[{ "files": ["src/legacy.ts"] }]'],
        ]),
        basePathOfRenamed: new Map(),
      },
    });

    expect(exceptionEntries).toEqual({
      records: [],
      invalid: [
        {
          place: AT_0,
          problem: {
            kind: "import-unverified",
            detail:
              "the record is new since the base revision, and its provenance source .constitution-carve-outs/cd-14.json#0 is not an entry at the base revision listing src/moved/legacy.ts under .constitution-carve-outs/cd-14.json: give it a whyChain, or remove its provenance to keep it as debt",
          },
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

const REASONED_CLAUSE_WIDE = {
  kind: "clause-wide-carve-out",
  clause: "team/TM-1#no-tmp-files",
  reason: "the whole clause is held",
} as const;

const parsedWithOptionalWhyChains = (request: {
  readonly entries: readonly PlacedEntry[];
  readonly baseline: ExceptionBaseline;
}) =>
  parseExceptionEntries({ ...request, selection: SELECTION, fileExceptionWhyChains: "optional" });

describe("parseExceptionEntries when file exception why-chains are optional", () => {
  it("accepts an authorised location and a file carve-out that give only a reason", () => {
    const parsed = parsedWithOptionalWhyChains({
      entries: [
        { place: AT_0, entry: REASONED_LOCATION },
        { place: AT_1, entry: REASONED_CARVE_OUT },
      ],
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(parsed).toEqual({
      records: [
        { ...REASONED_LOCATION, clause: CLASS_SYNTAX, mechanism: "walker" },
        { ...REASONED_CARVE_OUT, clause: CLASS_SYNTAX, mechanism: "walker" },
      ],
      invalid: [],
    });
  });

  it("accepts a reason-only record that is new since a base revision holding no exceptions", () => {
    expect(
      parsedWithOptionalWhyChains({
        entries: [
          { place: AT_0, entry: REASONED_LOCATION },
          { place: AT_1, entry: REASONED_CARVE_OUT },
        ],
        baseline: NOTHING_AT_BASE,
      }).invalid,
    ).toEqual([]);
  });

  it("refuses a reason-only authorised location whose reason is blank", () => {
    const parsed = parsedWithOptionalWhyChains({
      entries: [
        { place: AT_0, entry: { ...REASONED_LOCATION, reason: "" } },
        { place: AT_1, entry: { ...REASONED_LOCATION, file: "src/blank.ts", reason: " \t " } },
      ],
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(parsed).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "evidence-refused", detail: expect.any(String) },
        },
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 1 },
          problem: { kind: "evidence-refused", detail: expect.any(String) },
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
      const parsed = parsedWithOptionalWhyChains({
        entries: [
          { place: AT_0, entry: { ...entry, whyChain: SHORT_CHAIN } },
          {
            place: AT_1,
            entry: { ...entry, file: "src/chained.ts", whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN },
          },
        ],
        baseline: UNMEASURED_EXCEPTION_BASELINE,
      });

      expect(parsed).toEqual({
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
            problem: { kind: "why-chain-refused", detail: expect.any(String) },
          },
        ],
      });
    },
  );

  it("keeps a blank reason beside a why-chain as it is while file exception why-chains are required", () => {
    expect(
      parseExceptionEntries({
        entries: [{ place: AT_0, entry: { ...FILE_CARVE_OUT, reason: "" } }],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: UNMEASURED_EXCEPTION_BASELINE,
      }).invalid,
    ).toEqual([]);
  });

  it("still verifies provenance a file record supplies against the base revision", () => {
    const parsed = parsedWithOptionalWhyChains({
      entries: [{ place: AT_0, entry: IMPORTED_CARVE_OUT }],
      baseline: NOTHING_AT_BASE,
    });

    expect(parsed).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "import-unverified" },
        },
      ],
    });
  });

  it("still refuses malformed provenance a file record supplies", () => {
    const parsed = parsedWithOptionalWhyChains({
      entries: [
        {
          place: AT_0,
          entry: {
            ...REASONED_CARVE_OUT,
            provenance: { ...FICTIONAL_DEBT_PROVENANCE, decision: " \t " },
          },
        },
      ],
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(parsed).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "evidence-refused" },
        },
      ],
    });
  });

  it("still judges a clause-wide carve-out's why-chain", () => {
    const parsed = parsedWithOptionalWhyChains({
      entries: [{ place: AT_0, entry: { ...REASONED_CLAUSE_WIDE, whyChain: "because" } }],
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(parsed).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "why-chain-refused" },
        },
      ],
    });
  });

  it("still refuses a reason-only record for a clause whose discipline refuses exceptions", () => {
    expect(
      parseExceptionEntries({
        entries: [{ place: AT_0, entry: { ...REASONED_CARVE_OUT, clause: "CD-1#any-cast" } }],
        selection: {
          selected: [
            {
              address: {
                ruleSet: TOOL_RULE_SET,
                discipline: disciplineIdOf("CD-1"),
                clause: clauseIdOf("any-cast"),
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
      }).invalid,
    ).toEqual([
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
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: REASONED_LOCATION }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: NOTHING_AT_BASE,
    });

    expect(exceptionEntries).toEqual({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "evidence-refused", detail: expect.any(String) },
        },
      ],
    });
  });
});

describe("parseExceptionEntries holds a file carve-out as debt, which needs no why-chain whatever fileExceptionWhyChains says", () => {
  it.each(["required", "optional"] as const)(
    "accepts a reason-only file carve-out while file exception why-chains are %s",
    (fileExceptionWhyChains) => {
      const exceptionEntries = parseExceptionEntries({
        entries: [{ place: AT_0, entry: REASONED_CARVE_OUT }],
        selection: SELECTION,
        fileExceptionWhyChains,
        baseline: NOTHING_AT_BASE,
      });

      expect(exceptionEntries).toEqual({
        records: [{ ...REASONED_CARVE_OUT, clause: CLASS_SYNTAX, mechanism: "walker" }],
        invalid: [],
      });
    },
  );

  it.each(["required", "optional"] as const)(
    "accepts a file carve-out that gives no reason, or a blank one, while file exception why-chains are %s",
    (fileExceptionWhyChains) => {
      const bare = {
        kind: "file-carve-out",
        clause: "CD-14#class-syntax",
        file: "src/legacy.ts",
      } as const;

      const exceptionEntries = parseExceptionEntries({
        entries: [
          { place: AT_0, entry: bare },
          { place: AT_1, entry: { ...bare, file: "src/blank.ts", reason: " " } },
        ],
        selection: SELECTION,
        fileExceptionWhyChains,
        baseline: NOTHING_AT_BASE,
      });

      expect(exceptionEntries).toEqual({
        records: [
          { ...bare, clause: CLASS_SYNTAX, mechanism: "walker" },
          { ...bare, file: "src/blank.ts", reason: " ", clause: CLASS_SYNTAX, mechanism: "walker" },
        ],
        invalid: [],
      });
    },
  );

  it("accepts a file carve-out with a why-chain and no reason", () => {
    expect(
      parseExceptionEntries({
        entries: [
          {
            place: AT_0,
            entry: {
              kind: "file-carve-out",
              clause: "CD-14#class-syntax",
              file: "src/legacy.ts",
              whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
            },
          },
        ],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: UNMEASURED_EXCEPTION_BASELINE,
      }).invalid,
    ).toEqual([]);
  });

  it("reads a records document whose file carve-out gives no reason", () => {
    const read = exceptionEntriesOfDocument({
      document: {
        version: 1,
        exceptions: [
          { kind: "file-carve-out", clause: "CD-14#class-syntax", file: "src/legacy.ts" },
        ],
      },
    });

    expect(read).toEqual({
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
    const read = exceptionEntriesOfDocument({ document: { version: 1, exceptions: [entry] } });

    expect(read).toMatchObject({ outcome: "failed" });
  });

  it("still judges the why-chain and provenance a file carve-out supplies while file exception why-chains are required", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [
        { place: AT_0, entry: { ...REASONED_CARVE_OUT, whyChain: SHORT_CHAIN } },
        { place: AT_1, entry: IMPORTED_CARVE_OUT },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: NOTHING_AT_BASE,
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        { place: AT_0, problem: { kind: "why-chain-refused" } },
        { place: AT_1, problem: { kind: "import-unverified" } },
      ],
    });
  });
});

const LEGACY_CARVE_OUT = { ...FILE_CARVE_OUT, whyChain: LEGACY_WHY_CHAIN };

const LEGACY_CLAUSE_WIDE = { ...CLAUSE_WIDE, whyChain: LEGACY_WHY_CHAIN };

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
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: LEGACY_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [LEGACY_CARVE_OUT],
        sourceTextsAtBase: new Map(),
      }),
    });

    expect(exceptionEntries).toEqual({ records: [LEGACY_RECORD], invalid: [] });
  });

  it("accepts a legacy chain whose entry base holds unchanged at another position", () => {
    expect(
      parseExceptionEntries({
        entries: [{ place: AT_0, entry: LEGACY_CARVE_OUT }],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: baselineHolding({
          entriesAtBase: [LOCATION, LEGACY_CARVE_OUT],
          sourceTextsAtBase: new Map(),
        }),
      }).invalid,
    ).toEqual([]);
  });

  it("accepts a legacy chain when no base revision was measured, for the run to report as unmeasured", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: LEGACY_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(exceptionEntries).toEqual({ records: [LEGACY_RECORD], invalid: [] });
  });

  it("refuses a legacy chain on an entry edited since base, naming the causal contract", () => {
    const edited = { ...LEGACY_CARVE_OUT, reason: "legacy class, now partly paid down" };

    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: edited }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [LEGACY_CARVE_OUT],
        sourceTextsAtBase: new Map(),
      }),
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "why-chain-refused",
            detail: expect.stringContaining("docs/why-chain-contract.md"),
          },
        },
      ],
    });
  });

  it("refuses a legacy chain whose keys were reordered since base, as an edit", () => {
    const reordered = {
      ...FILE_CARVE_OUT,
      whyChain: {
        owner: LEGACY_WHY_CHAIN.owner,
        rootCause: LEGACY_WHY_CHAIN.rootCause,
        whys: LEGACY_WHY_CHAIN.whys,
      },
    };

    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: reordered }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [LEGACY_CARVE_OUT],
        sourceTextsAtBase: new Map(),
      }),
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "why-chain-refused" },
        },
      ],
    });
  });

  it("refuses a legacy chain on a new entry when base holds no exceptions file", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: LEGACY_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: NOTHING_AT_BASE,
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "why-chain-refused" },
        },
      ],
    });
  });

  it("refuses a legacy chain when the base exceptions file does not parse, since base then holds no entries", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: LEGACY_CARVE_OUT }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: exceptionEntriesOfText({ text: "{ not json" }),
        sourceTextsAtBase: new Map(),
      }),
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "why-chain-refused" },
        },
      ],
    });
  });

  it("refuses a legacy chain unchanged since base that fails the earlier floor", () => {
    const ownerless = { ...FILE_CARVE_OUT, whyChain: { ...LEGACY_WHY_CHAIN, owner: "" } };

    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: ownerless }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({ entriesAtBase: [ownerless], sourceTextsAtBase: new Map() }),
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "why-chain-refused" },
        },
      ],
    });
  });

  it("judges a clause-wide carve-out's legacy chain against base too", () => {
    expect(
      parseExceptionEntries({
        entries: [{ place: AT_0, entry: LEGACY_CLAUSE_WIDE }],
        selection: SELECTION,
        fileExceptionWhyChains: "required",
        baseline: baselineHolding({
          entriesAtBase: [LEGACY_CLAUSE_WIDE],
          sourceTextsAtBase: new Map(),
        }),
      }).invalid,
    ).toEqual([]);

    const exceptionEntries = parseExceptionEntries({
      entries: [{ place: AT_0, entry: LEGACY_CLAUSE_WIDE }],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: NOTHING_AT_BASE,
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: { kind: "why-chain-refused" },
        },
      ],
    });
  });

  it("refuses a chain that adds only rootCheck, naming readback as its missing partner", () => {
    const exceptionEntries = parseExceptionEntries({
      entries: [
        {
          place: AT_0,
          entry: {
            ...FILE_CARVE_OUT,
            whyChain: { ...LEGACY_WHY_CHAIN, rootCheck: VERSION_ONE_CAUSAL_WHY_CHAIN.rootCheck },
          },
        },
      ],
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: baselineHolding({
        entriesAtBase: [LEGACY_CARVE_OUT],
        sourceTextsAtBase: new Map(),
      }),
    });

    expect(exceptionEntries).toMatchObject({
      records: [],
      invalid: [
        {
          place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
          problem: {
            kind: "why-chain-refused",
            detail: expect.stringContaining("`whyChain.readback` is required beside `rootCheck`"),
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
    const legacyChains = legacyChainsIn({ entries });

    expect(legacyChains).toBe(presence);
  });
});

const CLASS_SYNTAX_ADDRESS = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-14"),
  clause: clauseIdOf("class-syntax"),
};

const AUDIT = "walker" as const;

const IMPORTED_EXCEPTION_RECORD: ExceptionRecord = {
  kind: "file-carve-out",
  clause: CLASS_SYNTAX_ADDRESS,
  mechanism: AUDIT,
  file: repoPathOf("src/legacy.ts"),
  reason: IMPORTED_CARVE_OUT.reason,
  provenance: IMPORTED_CARVE_OUT.provenance,
};

describe("recordImportOf names the provenance source of an imported record, and of no other", () => {
  it.each<{
    readonly label: string;
    readonly record: ExceptionRecord;
    readonly recordImport: ImportEvidence;
  }>([
    {
      label: "an imported file carve-out",
      record: IMPORTED_EXCEPTION_RECORD,
      recordImport: { imported: "yes", source: IMPORTED_CARVE_OUT.provenance.source },
    },
    {
      label: "a chained record that also gives provenance",
      record: { ...IMPORTED_EXCEPTION_RECORD, whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN },
      recordImport: { imported: "no" },
    },
    {
      label: "a reason-only record",
      record: {
        kind: "authorised-location",
        clause: CLASS_SYNTAX_ADDRESS,
        mechanism: AUDIT,
        file: repoPathOf("src/factory.ts"),
        reason: REASONED_LOCATION.reason,
      },
      recordImport: { imported: "no" },
    },
    {
      label: "a clause-wide carve-out",
      record: {
        kind: "clause-wide-carve-out",
        clause: CLASS_SYNTAX_ADDRESS,
        mechanism: AUDIT,
        reason: CLAUSE_WIDE.reason,
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
      },
      recordImport: { imported: "no" },
    },
  ])("reads $label", ({ record, recordImport }) => {
    const imported = recordImportOf({ record });

    expect(imported).toEqual(recordImport);
  });
});

const SINGLE_FILE_TEXT = `{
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

describe("parseExceptionEntries over the entries of a discipline-exceptions.json text placed in that file", () => {
  it("reads the entries of a discipline-exceptions.json text as records, placing each invalid one by its position in that file", () => {
    const singleFile = createRepoPath("discipline-exceptions.json");
    assert(singleFile.outcome === "ok");
    const entries = mapEntriesToSingleFilePlaces({
      entries: exceptionEntriesOfText({ text: SINGLE_FILE_TEXT }),
      file: singleFile.value,
    });

    const parsed = parseExceptionEntries({
      entries,
      selection: SELECTION,
      fileExceptionWhyChains: "required",
      baseline: UNMEASURED_EXCEPTION_BASELINE,
    });

    expect(parsed).toEqual({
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
