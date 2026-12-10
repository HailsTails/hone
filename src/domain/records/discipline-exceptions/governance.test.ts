import { assert, describe, expect, it } from "vitest";

import type { Finding } from "../../finding/governance.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import type { NativeException } from "../../runner/runner-result-types.ts";
import { everyOk } from "../../settings/every-ok.ts";
import type { ExceptionRecord } from "./exception-record.ts";
import { applyGovernance, type GovernanceRequest } from "./governance.ts";
import type { VersionOneWhyChain } from "./version-one-why-chain.ts";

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

const FILE_A = "src/a.ts";
const FILE_B = "src/b.ts";
const PACKAGE_JSON = "package.json";
const audit = "walker" as const;
const eslint = "eslint" as const;

const createNoClassFindings = (addresses: { readonly noClass: ClauseAddress }) => {
  const noClassInA = {
    clause: addresses.noClass,
    anchor: { line: 3, column: 5 },
    snippet: "class A {}",
    mechanism: audit,
  } satisfies Omit<Finding, "file">;

  const noClassInB = {
    clause: addresses.noClass,
    anchor: { line: 8, column: 1 },
    snippet: "class B {}",
    mechanism: audit,
  } satisfies Omit<Finding, "file">;

  return { noClassInA, noClassInB };
};

const createNoClassRecords = (addresses: { readonly noClass: ClauseAddress }) => {
  const locatedNoClassInA = {
    kind: "authorised-location",
    provenance: {
      kind: "existing-authorisation",
      source:
        "fictional unit fixture core/governance/governance.test.ts#locatedNoClassInA; not historical authorisation",
    },
    clause: addresses.noClass,
    mechanism: audit,
    reason: "the adapter factory wraps the parser's class",
  } satisfies Omit<Extract<ExceptionRecord, { kind: "authorised-location" }>, "file">;

  const carvedNoClassInA = {
    kind: "file-carve-out",
    clause: addresses.noClass,
    mechanism: audit,
    reason: "the parser adapter is unpaid debt",
    whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
  } satisfies Omit<Extract<ExceptionRecord, { kind: "file-carve-out" }>, "file">;

  const carvedNoClassEverywhere = {
    kind: "clause-wide-carve-out",
    clause: addresses.noClass,
    mechanism: audit,
    reason: "the whole clause is unpaid debt",
    whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
  } satisfies ExceptionRecord;

  return { locatedNoClassInA, carvedNoClassInA, carvedNoClassEverywhere };
};

const createNoClassNativeExceptions = (addresses: { readonly noClass: ClauseAddress }) => {
  const scriptRuleOff = {
    kind: "command-line-option",
    clause: addresses.noClass,
    script: "lint",
    option: "--rule no-class:off",
    cause: { kind: "weakens-run" },
  } as const;

  const expectationInA = {
    kind: "inline-disable",
    clause: addresses.noClass,
    line: 4,
    text: "// @ts-expect-error legacy",
    reach: "one-clause",
  } as const;

  const bareDisableInA = {
    kind: "inline-disable",
    clause: addresses.noClass,
    line: 1,
    text: "/* eslint-disable */",
    reach: "every-selected-clause",
  } as const;

  return { scriptRuleOff, expectationInA, bareDisableInA };
};

const createNoClassFixtures = (addresses: { readonly noClass: ClauseAddress }) => ({
  noClass: addresses.noClass,
  ...createNoClassFindings(addresses),
  ...createNoClassRecords(addresses),
  ...createNoClassNativeExceptions(addresses),
});

const createNoForOfFixtures = (addresses: { readonly noForOf: ClauseAddress }) => {
  const locatedNoForOfInA = {
    kind: "authorised-location",
    provenance: {
      kind: "existing-authorisation",
      source:
        "fictional unit fixture core/governance/governance.test.ts#locatedNoForOfInA; not historical authorisation",
    },
    clause: addresses.noForOf,
    mechanism: audit,
    reason: "the stream drain is an authorised site",
  } satisfies Omit<Extract<ExceptionRecord, { kind: "authorised-location" }>, "file">;

  return { noForOf: addresses.noForOf, locatedNoForOfInA };
};

const createProbeFixtures = (addresses: { readonly probeNoClass: ClauseAddress }) => {
  const carvedProbeNoClassInA = {
    kind: "file-carve-out",
    clause: addresses.probeNoClass,
    mechanism: audit,
    reason: "the probe rule set's debt",
    whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
  } satisfies Omit<Extract<ExceptionRecord, { kind: "file-carve-out" }>, "file">;

  return { carvedProbeNoClassInA };
};

const inlineRun = (request: {
  readonly nativeExceptions: readonly NativeException[];
}): GovernanceRequest["runs"][number] => ({
  mechanism: audit,
  nativeExceptions: request.nativeExceptions,
  coverableKinds: ["inline-disable"],
});

const nothingTouched: TouchedSet = { measured: "yes", paths: new Set() };
const unmeasured: TouchedSet = { measured: "no", base: { state: "not-given" } };

const quietWalker = { mechanism: audit, nativeExceptions: [], coverableKinds: [] };

const nothingGoverned = {
  findings: [],
  exempted: [],
  stale: [],
  forfeited: [],
  doublyHeld: [],
  unrecorded: [],
};

describe("applyGovernance with no records", () => {
  it("keeps every finding and lists nothing else", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA } = createNoClassFixtures({ noClass: noClassAddress.value });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      findings: [{ ...noClassInA, file: fileA.value }],
    });
  });
});

describe("applyGovernance with provenance-only inherited debt", () => {
  it("preserves provenance when exempting untouched debt and forfeits the same complete record when touched", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass, noClassInA } = createNoClassFixtures({ noClass: noClassAddress.value });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const inheritedDebt: ExceptionRecord = {
      kind: "file-carve-out",
      clause: noClass,
      mechanism: audit,
      file: fileA.value,
      reason: "fictional inherited-debt fixture",
      provenance: {
        kind: "inherited-debt",
        source: "fictional unit input governance.test.ts; not historical debt",
        decision: "fictional initial baseline assertion; not a live debt decision",
      },
    };

    const governedUntouched = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [inheritedDebt],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    const governedTouched = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [inheritedDebt],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [quietWalker],
    });

    expect({ governedUntouched, governedTouched }).toEqual({
      governedUntouched: {
        ...nothingGoverned,
        exempted: [{ finding: { ...noClassInA, file: fileA.value }, by: [inheritedDebt] }],
      },
      governedTouched: {
        ...nothingGoverned,
        findings: [{ ...noClassInA, file: fileA.value }],
        forfeited: [inheritedDebt],
      },
    });
  });
});

describe("applyGovernance rule 3, exempt", () => {
  it("exempts a finding whose clause and file an authorised location names, and leaves it out of findings", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA, locatedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [{ ...locatedNoClassInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      exempted: [
        {
          finding: { ...noClassInA, file: fileA.value },
          by: [{ ...locatedNoClassInA, file: fileA.value }],
        },
      ],
    });
  });

  it("exempts a finding whose clause and file an untouched file carve-out names", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA, carvedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [{ ...carvedNoClassInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      exempted: [
        {
          finding: { ...noClassInA, file: fileA.value },
          by: [{ ...carvedNoClassInA, file: fileA.value }],
        },
      ],
    });
  });

  it("exempts a finding in any file whose clause a clause-wide carve-out names", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA, noClassInB, carvedNoClassEverywhere } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const governed = applyGovernance({
      findings: [
        { ...noClassInA, file: fileA.value },
        { ...noClassInB, file: fileB.value },
      ],
      records: [carvedNoClassEverywhere],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      exempted: [
        { finding: { ...noClassInA, file: fileA.value }, by: [carvedNoClassEverywhere] },
        { finding: { ...noClassInB, file: fileB.value }, by: [carvedNoClassEverywhere] },
      ],
    });
  });

  it("credits every record that names the finding, in the records' order", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA, carvedNoClassInA, carvedNoClassEverywhere } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [carvedNoClassEverywhere, { ...carvedNoClassInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed.exempted).toEqual([
      {
        finding: { ...noClassInA, file: fileA.value },
        by: [carvedNoClassEverywhere, { ...carvedNoClassInA, file: fileA.value }],
      },
    ]);
  });

  it("does not exempt a finding in a file the record does not name", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInB, locatedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInB, file: fileB.value }],
      records: [{ ...locatedNoClassInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed.findings).toEqual([{ ...noClassInB, file: fileB.value }]);
  });

  it("does not exempt a finding of a clause the record does not name", () => {
    const addresses = everyOk({
      entries: ["CD-14#no-class-syntax", "CD-15#no-for-of"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [noClassAddress, noForOfAddress] = addresses.value;
    const { noClassInA } = createNoClassFixtures({ noClass: noClassAddress });
    const { locatedNoForOfInA } = createNoForOfFixtures({ noForOf: noForOfAddress });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [{ ...locatedNoForOfInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed.findings).toEqual([{ ...noClassInA, file: fileA.value }]);
  });

  it("does not exempt a shared clause's finding by a named rule set's record of the same discipline and clause", () => {
    const addresses = everyOk({
      entries: ["CD-14#no-class-syntax", "probe/CD-14#no-class-syntax"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [noClassAddress, probeNoClassAddress] = addresses.value;
    const { noClassInA } = createNoClassFixtures({ noClass: noClassAddress });
    const { carvedProbeNoClassInA } = createProbeFixtures({ probeNoClass: probeNoClassAddress });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [{ ...carvedProbeNoClassInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed.findings).toEqual([{ ...noClassInA, file: fileA.value }]);
  });
});

describe("applyGovernance rule 1, forfeit", () => {
  it("forfeits a file carve-out whose file was touched, and it exempts nothing", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA, carvedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [{ ...carvedNoClassInA, file: fileA.value }],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      findings: [{ ...noClassInA, file: fileA.value }],
      forfeited: [{ ...carvedNoClassInA, file: fileA.value }],
    });
  });

  it("does not forfeit an authorised location whose file was touched", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA, locatedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [{ ...locatedNoClassInA, file: fileA.value }],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      exempted: [
        {
          finding: { ...noClassInA, file: fileA.value },
          by: [{ ...locatedNoClassInA, file: fileA.value }],
        },
      ],
    });
  });

  it("does not forfeit a clause-wide carve-out when a file it covers was touched", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA, carvedNoClassEverywhere } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [carvedNoClassEverywhere],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      exempted: [{ finding: { ...noClassInA, file: fileA.value }, by: [carvedNoClassEverywhere] }],
    });
  });

  it("forfeits nothing when the touched set is unmeasured, so the file carve-out still exempts", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA, carvedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [{ ...carvedNoClassInA, file: fileA.value }],
      touched: unmeasured,
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      exempted: [
        {
          finding: { ...noClassInA, file: fileA.value },
          by: [{ ...carvedNoClassInA, file: fileA.value }],
        },
      ],
    });
  });
});

describe("applyGovernance rule 1, forfeiture assessed elsewhere", () => {
  it("forfeits nothing when the touched set is measured elsewhere, so the file carve-out still exempts", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA, carvedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [{ ...carvedNoClassInA, file: fileA.value }],
      touched: { measured: "elsewhere" },
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      exempted: [
        {
          finding: { ...noClassInA, file: fileA.value },
          by: [{ ...carvedNoClassInA, file: fileA.value }],
        },
      ],
    });
  });

  it("forfeits nothing when the touched set is left to a later change, so the file carve-out still exempts", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA, carvedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [{ ...carvedNoClassInA, file: fileA.value }],
      touched: { measured: "later-change" },
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      exempted: [
        {
          finding: { ...noClassInA, file: fileA.value },
          by: [{ ...carvedNoClassInA, file: fileA.value }],
        },
      ],
    });
  });
});

describe("applyGovernance rule 2, doubly held", () => {
  it("lists a clause and file held by both an authorised location and a file carve-out, and neither exempts", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass, noClassInA, locatedNoClassInA, carvedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [
        { ...locatedNoClassInA, file: fileA.value },
        { ...carvedNoClassInA, file: fileA.value },
      ],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      findings: [{ ...noClassInA, file: fileA.value }],
      doublyHeld: [{ clause: noClass, file: fileA.value, mechanism: audit }],
    });
  });

  it("lists a doubly-held clause and file that no finding hits", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass, locatedNoClassInA, carvedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [
        { ...locatedNoClassInA, file: fileA.value },
        { ...carvedNoClassInA, file: fileA.value },
      ],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      doublyHeld: [{ clause: noClass, file: fileA.value, mechanism: audit }],
    });
  });

  it("does not list a pair whose file carve-out was forfeited, and the authorised location exempts", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA, locatedNoClassInA, carvedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [
        { ...locatedNoClassInA, file: fileA.value },
        { ...carvedNoClassInA, file: fileA.value },
      ],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      exempted: [
        {
          finding: { ...noClassInA, file: fileA.value },
          by: [{ ...locatedNoClassInA, file: fileA.value }],
        },
      ],
      forfeited: [{ ...carvedNoClassInA, file: fileA.value }],
    });
  });
});

describe("applyGovernance rule 4, stale", () => {
  it("lists a record in force that is credited for no finding", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInB, locatedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInB, file: fileB.value }],
      records: [{ ...locatedNoClassInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      findings: [{ ...noClassInB, file: fileB.value }],
      stale: [{ ...locatedNoClassInA, file: fileA.value }],
    });
  });

  it("lists an uncredited clause-wide carve-out", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { carvedNoClassEverywhere } = createNoClassFixtures({ noClass: noClassAddress.value });

    const governed = applyGovernance({
      findings: [],
      records: [carvedNoClassEverywhere],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed.stale).toEqual([carvedNoClassEverywhere]);
  });

  it("does not list a forfeited record as stale", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { carvedNoClassInA } = createNoClassFixtures({ noClass: noClassAddress.value });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...carvedNoClassInA, file: fileA.value }],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [quietWalker],
    });

    expect(governed.stale).toEqual([]);
  });
});

describe("applyGovernance rule 4, records credited by a native exception they hold", () => {
  it("does not list a file record as stale when it holds an inline disable and no finding", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { carvedNoClassInA, expectationInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...carvedNoClassInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [inlineRun({ nativeExceptions: [{ ...expectationInA, file: fileA.value }] })],
    });

    expect(governed.stale).toEqual([]);
  });

  it("does not list a record as stale when it holds a coverable native exception and no finding", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass, locatedNoClassInA } = createNoClassFixtures({ noClass: noClassAddress.value });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...locatedNoClassInA, file: fileA.value, mechanism: eslint }],
      touched: nothingTouched,
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [{ kind: "config-override", clause: noClass, file: fileA.value }],
          coverableKinds: ["config-override"],
        },
      ],
    });

    expect(governed.stale).toEqual([]);
  });

  it("lists a record as stale when the native exception it matches is of a kind its run does not make coverable", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { carvedNoClassInA, expectationInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...carvedNoClassInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [
        {
          mechanism: audit,
          nativeExceptions: [{ ...expectationInA, file: fileA.value }],
          coverableKinds: [],
        },
      ],
    });

    expect(governed.stale).toEqual([{ ...carvedNoClassInA, file: fileA.value }]);
  });
});

describe("applyGovernance rule 5, unrecorded", () => {
  it("lists nothing when no run reports a native exception", () => {
    const governed = applyGovernance({
      findings: [],
      records: [],
      touched: nothingTouched,
      runs: [quietWalker, { mechanism: eslint, nativeExceptions: [], coverableKinds: [] }],
    });

    expect(governed.unrecorded).toEqual([]);
  });

  it("records a native exception of a coverable kind that an authorised location naming its clause and file matches", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass, locatedNoClassInA } = createNoClassFixtures({ noClass: noClassAddress.value });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...locatedNoClassInA, file: fileA.value, mechanism: eslint }],
      touched: nothingTouched,
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [{ kind: "config-override", clause: noClass, file: fileA.value }],
          coverableKinds: ["config-override"],
        },
      ],
    });

    expect(governed.unrecorded).toEqual([]);
  });

  it("lists, attributed to its mechanism, a native exception of a kind its run does not make coverable", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass, locatedNoClassInA } = createNoClassFixtures({ noClass: noClassAddress.value });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...locatedNoClassInA, file: fileA.value, mechanism: eslint }],
      touched: nothingTouched,
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [
            {
              kind: "inline-disable",
              clause: noClass,
              file: fileA.value,
              line: 7,
              text: "// eslint-disable-line no-class",
              reach: "one-clause",
            },
          ],
          coverableKinds: ["config-override"],
        },
      ],
    });

    expect(governed.unrecorded).toEqual([
      {
        kind: "inline-disable",
        clause: noClass,
        file: fileA.value,
        line: 7,
        text: "// eslint-disable-line no-class",
        reach: "one-clause",
        mechanism: eslint,
      },
    ]);
  });

  it("lists a native exception of a coverable kind that no record matches", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass } = createNoClassFixtures({ noClass: noClassAddress.value });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [],
      touched: nothingTouched,
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [{ kind: "config-override", clause: noClass, file: fileA.value }],
          coverableKinds: ["config-override"],
        },
      ],
    });

    expect(governed.unrecorded).toEqual([
      { kind: "config-override", clause: noClass, file: fileA.value, mechanism: eslint },
    ]);
  });

  it("lists a native exception whose matching record names another file", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass, locatedNoClassInA } = createNoClassFixtures({ noClass: noClassAddress.value });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...locatedNoClassInA, file: fileA.value, mechanism: eslint }],
      touched: nothingTouched,
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [{ kind: "config-override", clause: noClass, file: fileB.value }],
          coverableKinds: ["config-override"],
        },
      ],
    });

    expect(governed.unrecorded).toEqual([
      { kind: "config-override", clause: noClass, file: fileB.value, mechanism: eslint },
    ]);
  });

  it("lists a native exception whose kind only another run makes coverable", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass, locatedNoClassInA } = createNoClassFixtures({ noClass: noClassAddress.value });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...locatedNoClassInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [],
          coverableKinds: ["config-override"],
        },
        {
          mechanism: audit,
          nativeExceptions: [{ kind: "config-override", clause: noClass, file: fileA.value }],
          coverableKinds: [],
        },
      ],
    });

    expect(governed.unrecorded).toEqual([
      { kind: "config-override", clause: noClass, file: fileA.value, mechanism: audit },
    ]);
  });

  it("lists a native exception that only a forfeited file carve-out matches, since the forfeited record no longer holds it", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass, carvedNoClassInA } = createNoClassFixtures({ noClass: noClassAddress.value });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...carvedNoClassInA, file: fileA.value, mechanism: eslint }],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [{ kind: "config-override", clause: noClass, file: fileA.value }],
          coverableKinds: ["config-override"],
        },
      ],
    });

    expect(governed.unrecorded).toEqual([
      { kind: "config-override", clause: noClass, file: fileA.value, mechanism: eslint },
    ]);
  });

  it("records a native exception in any file that a clause-wide carve-out matches", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass, carvedNoClassEverywhere } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const eslintSuppressionsFile = createRepoPath("eslint-suppressions.json");
    assert(eslintSuppressionsFile.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...carvedNoClassEverywhere, mechanism: eslint }],
      touched: nothingTouched,
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [
            {
              kind: "suppression-entry",
              clause: noClass,
              file: fileB.value,
              location: eslintSuppressionsFile.value,
            },
          ],
          coverableKinds: ["suppression-entry"],
        },
      ],
    });

    expect(governed.unrecorded).toEqual([]);
  });

  it("lists a command-line option that a file carve-out on its location matches, even where its run makes the kind coverable", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { carvedNoClassInA, scriptRuleOff } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const packageJson = createRepoPath(PACKAGE_JSON);
    assert(packageJson.outcome === "ok");
    const carvedNoClassInPackageJson = {
      ...carvedNoClassInA,
      mechanism: eslint,
      file: packageJson.value,
    };

    const governed = applyGovernance({
      findings: [],
      records: [carvedNoClassInPackageJson],
      touched: nothingTouched,
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [{ ...scriptRuleOff, location: packageJson.value }],
          coverableKinds: ["command-line-option"],
        },
      ],
    });

    expect(governed.unrecorded).toEqual([
      { ...scriptRuleOff, location: packageJson.value, mechanism: eslint },
    ]);
  });

  it("lists a command-line option that a clause-wide carve-out matches, even where its run makes the kind coverable", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { carvedNoClassEverywhere, scriptRuleOff } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const packageJson = createRepoPath(PACKAGE_JSON);
    assert(packageJson.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...carvedNoClassEverywhere, mechanism: eslint }],
      touched: nothingTouched,
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [{ ...scriptRuleOff, location: packageJson.value }],
          coverableKinds: ["command-line-option"],
        },
      ],
    });

    expect(governed.unrecorded).toEqual([
      { ...scriptRuleOff, location: packageJson.value, mechanism: eslint },
    ]);
  });

  it("lists a native exception that hides no finding", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass, noClassInB } = createNoClassFixtures({ noClass: noClassAddress.value });
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInB, file: fileB.value }],
      records: [],
      touched: nothingTouched,
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [{ kind: "ignore", clause: noClass, file: fileA.value }],
          coverableKinds: [],
        },
      ],
    });

    expect(governed.unrecorded).toEqual([
      { kind: "ignore", clause: noClass, file: fileA.value, mechanism: eslint },
    ]);
  });
});

describe("applyGovernance rule 5, inline disables a file record holds", () => {
  it("records an inline disable that a file carve-out on its clause and file holds", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { carvedNoClassInA, expectationInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...carvedNoClassInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [inlineRun({ nativeExceptions: [{ ...expectationInA, file: fileA.value }] })],
    });

    expect(governed).toEqual(nothingGoverned);
  });

  it("records an inline disable that an authorised location on its clause and file holds", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { locatedNoClassInA, expectationInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...locatedNoClassInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [inlineRun({ nativeExceptions: [{ ...expectationInA, file: fileA.value }] })],
    });

    expect(governed).toEqual(nothingGoverned);
  });

  it("records an inline disable naming no rule once a file record holds it for each clause it escapes", () => {
    const addresses = everyOk({
      entries: ["CD-14#no-class-syntax", "CD-15#no-for-of"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [noClassAddress, noForOfAddress] = addresses.value;
    const { carvedNoClassInA, bareDisableInA } = createNoClassFixtures({ noClass: noClassAddress });
    const { noForOf } = createNoForOfFixtures({ noForOf: noForOfAddress });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [
        { ...carvedNoClassInA, file: fileA.value },
        { ...carvedNoClassInA, file: fileA.value, clause: noForOf },
      ],
      touched: nothingTouched,
      runs: [
        inlineRun({
          nativeExceptions: [
            { ...bareDisableInA, file: fileA.value },
            { ...bareDisableInA, file: fileA.value, clause: noForOf },
          ],
        }),
      ],
    });

    expect(governed.unrecorded).toEqual([]);
  });

  it("lists an inline disable naming no rule for each clause it escapes that no file record holds", () => {
    const addresses = everyOk({
      entries: ["CD-14#no-class-syntax", "CD-15#no-for-of"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [noClassAddress, noForOfAddress] = addresses.value;
    const { carvedNoClassInA, bareDisableInA } = createNoClassFixtures({ noClass: noClassAddress });
    const { noForOf } = createNoForOfFixtures({ noForOf: noForOfAddress });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...carvedNoClassInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [
        inlineRun({
          nativeExceptions: [
            { ...bareDisableInA, file: fileA.value },
            { ...bareDisableInA, file: fileA.value, clause: noForOf },
          ],
        }),
      ],
    });

    expect(governed.unrecorded).toEqual([
      { ...bareDisableInA, file: fileA.value, clause: noForOf, mechanism: audit },
    ]);
  });
});

describe("applyGovernance rule 5, inline disables no file record holds", () => {
  it("lists an inline disable that only a clause-wide carve-out matches, and lists that carve-out as stale", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { carvedNoClassEverywhere, expectationInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [carvedNoClassEverywhere],
      touched: nothingTouched,
      runs: [inlineRun({ nativeExceptions: [{ ...expectationInA, file: fileA.value }] })],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      stale: [carvedNoClassEverywhere],
      unrecorded: [{ ...expectationInA, file: fileA.value, mechanism: audit }],
    });
  });

  it("lists an inline disable whose file record names another file", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { carvedNoClassInA, expectationInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const carvedNoClassInB = { ...carvedNoClassInA, file: fileB.value };

    const governed = applyGovernance({
      findings: [],
      records: [carvedNoClassInB],
      touched: nothingTouched,
      runs: [inlineRun({ nativeExceptions: [{ ...expectationInA, file: fileA.value }] })],
    });

    expect(governed.unrecorded).toEqual([
      { ...expectationInA, file: fileA.value, mechanism: audit },
    ]);
  });

  it("lists an inline disable whose file record names another clause", () => {
    const addresses = everyOk({
      entries: ["CD-14#no-class-syntax", "CD-15#no-for-of"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [noClassAddress, noForOfAddress] = addresses.value;
    const { carvedNoClassInA, expectationInA } = createNoClassFixtures({ noClass: noClassAddress });
    const { noForOf } = createNoForOfFixtures({ noForOf: noForOfAddress });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...carvedNoClassInA, file: fileA.value, clause: noForOf }],
      touched: nothingTouched,
      runs: [inlineRun({ nativeExceptions: [{ ...expectationInA, file: fileA.value }] })],
    });

    expect(governed.unrecorded).toEqual([
      { ...expectationInA, file: fileA.value, mechanism: audit },
    ]);
  });
});

describe("applyGovernance rule 5, an inline disable added after adoption", () => {
  it("fails the run as unrecorded when the file has no record", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA, expectationInA } = createNoClassFixtures({ noClass: noClassAddress.value });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [inlineRun({ nativeExceptions: [{ ...expectationInA, file: fileA.value }] })],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      findings: [{ ...noClassInA, file: fileA.value }],
      unrecorded: [{ ...expectationInA, file: fileA.value, mechanism: audit }],
    });
  });

  it("fails the run as forfeited when the file is carved out, and lists every directive the forfeited carve-out held", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClassInA, carvedNoClassInA, expectationInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [{ ...noClassInA, file: fileA.value }],
      records: [{ ...carvedNoClassInA, file: fileA.value }],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [
        inlineRun({
          nativeExceptions: [
            { ...expectationInA, file: fileA.value },
            { ...expectationInA, file: fileA.value, line: 9 },
          ],
        }),
      ],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      findings: [{ ...noClassInA, file: fileA.value }],
      forfeited: [{ ...carvedNoClassInA, file: fileA.value }],
      unrecorded: [
        { ...expectationInA, file: fileA.value, mechanism: audit },
        { ...expectationInA, file: fileA.value, line: 9, mechanism: audit },
      ],
    });
  });
});

describe("applyGovernance rule 5, doubly held", () => {
  it("records a native exception whose clause and file a doubly-held pair names", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass, locatedNoClassInA, carvedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress.value,
    });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [
        { ...locatedNoClassInA, file: fileA.value, mechanism: eslint },
        { ...carvedNoClassInA, file: fileA.value, mechanism: eslint },
      ],
      touched: nothingTouched,
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [{ kind: "config-override", clause: noClass, file: fileA.value }],
          coverableKinds: ["config-override"],
        },
      ],
    });

    expect(governed).toEqual({
      ...nothingGoverned,
      doublyHeld: [{ clause: noClass, file: fileA.value, mechanism: eslint }],
    });
  });
});

describe("applyGovernance rule 5, mechanism", () => {
  it("lists a native exception whose only matching clause and file record belongs to another mechanism", () => {
    const noClassAddress = createClauseAddress("CD-14#no-class-syntax");
    assert(noClassAddress.outcome === "ok");
    const { noClass, locatedNoClassInA } = createNoClassFixtures({ noClass: noClassAddress.value });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [{ ...locatedNoClassInA, file: fileA.value }],
      touched: nothingTouched,
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [{ kind: "config-override", clause: noClass, file: fileA.value }],
          coverableKinds: ["config-override"],
        },
      ],
    });

    expect(governed.unrecorded).toEqual([
      { kind: "config-override", clause: noClass, file: fileA.value, mechanism: eslint },
    ]);
  });
});

describe("applyGovernance order", () => {
  it("keeps stale records in the records' order", () => {
    const addresses = everyOk({
      entries: ["CD-14#no-class-syntax", "CD-15#no-for-of"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [noClassAddress, noForOfAddress] = addresses.value;
    const { locatedNoClassInA, carvedNoClassEverywhere } = createNoClassFixtures({
      noClass: noClassAddress,
    });
    const { locatedNoForOfInA } = createNoForOfFixtures({ noForOf: noForOfAddress });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [
        { ...locatedNoForOfInA, file: fileA.value },
        carvedNoClassEverywhere,
        { ...locatedNoClassInA, file: fileA.value },
      ],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed.stale).toEqual([
      { ...locatedNoForOfInA, file: fileA.value },
      carvedNoClassEverywhere,
      { ...locatedNoClassInA, file: fileA.value },
    ]);
  });

  it("keeps forfeited records in the records' order", () => {
    const addresses = everyOk({
      entries: ["CD-14#no-class-syntax", "probe/CD-14#no-class-syntax"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [noClassAddress, probeNoClassAddress] = addresses.value;
    const { carvedNoClassInA } = createNoClassFixtures({ noClass: noClassAddress });
    const { carvedProbeNoClassInA } = createProbeFixtures({ probeNoClass: probeNoClassAddress });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [
        { ...carvedProbeNoClassInA, file: fileA.value },
        { ...carvedNoClassInA, file: fileA.value },
      ],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [quietWalker],
    });

    expect(governed.forfeited).toEqual([
      { ...carvedProbeNoClassInA, file: fileA.value },
      { ...carvedNoClassInA, file: fileA.value },
    ]);
  });

  it("keeps doubly-held pairs in the records' order", () => {
    const addresses = everyOk({
      entries: ["CD-14#no-class-syntax", "CD-15#no-for-of"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [noClassAddress, noForOfAddress] = addresses.value;
    const { noClass, locatedNoClassInA, carvedNoClassInA } = createNoClassFixtures({
      noClass: noClassAddress,
    });
    const { noForOf, locatedNoForOfInA } = createNoForOfFixtures({ noForOf: noForOfAddress });
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [
        { ...locatedNoForOfInA, file: fileA.value },
        { ...carvedNoClassInA, file: fileA.value, clause: noForOf },
        { ...locatedNoClassInA, file: fileA.value },
        { ...carvedNoClassInA, file: fileA.value },
      ],
      touched: nothingTouched,
      runs: [quietWalker],
    });

    expect(governed.doublyHeld).toEqual([
      { clause: noForOf, file: fileA.value, mechanism: audit },
      { clause: noClass, file: fileA.value, mechanism: audit },
    ]);
  });

  it("keeps unrecorded native exceptions in the runs' order, then each run's own order", () => {
    const addresses = everyOk({
      entries: ["CD-14#no-class-syntax", "CD-15#no-for-of"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [noClassAddress, noForOfAddress] = addresses.value;
    const { noClass } = createNoClassFixtures({ noClass: noClassAddress });
    const { noForOf } = createNoForOfFixtures({ noForOf: noForOfAddress });
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const governed = applyGovernance({
      findings: [],
      records: [],
      touched: nothingTouched,
      runs: [
        {
          mechanism: eslint,
          nativeExceptions: [
            { kind: "ignore", clause: noClass, file: fileB.value },
            { kind: "ignore", clause: noClass, file: fileA.value },
          ],
          coverableKinds: [],
        },
        {
          mechanism: audit,
          nativeExceptions: [{ kind: "ignore", clause: noForOf, file: fileA.value }],
          coverableKinds: [],
        },
      ],
    });

    expect(governed.unrecorded).toEqual([
      { kind: "ignore", clause: noClass, file: fileB.value, mechanism: eslint },
      { kind: "ignore", clause: noClass, file: fileA.value, mechanism: eslint },
      { kind: "ignore", clause: noForOf, file: fileA.value, mechanism: audit },
    ]);
  });
});
