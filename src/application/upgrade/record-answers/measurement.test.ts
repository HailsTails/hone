import { assert, describe, expect, it, vi } from "vitest";

import type { ExceptionBaseline } from "../../../domain/records/discipline-exceptions/exception-baseline.ts";
import type { StructuralExceptionEntry } from "../../../domain/records/discipline-exceptions/exception-entry.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import type {
  LegacyWhyChain,
  VersionOneWhyChain,
} from "../../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { FoundTreeFailure } from "../../../domain/repository/found-tree-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { TouchedSet } from "../../../domain/repository/touched-set.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { ExceptionEntryParser } from "../../ports/records/exception-entries.ts";
import type { FoundTreeExceptions } from "../../ports/records/exception-repository.ts";
import type { FoundTreeTextPort } from "../../ports/upgrade/found-tree-text.ts";
import {
  readBaselineAtBase,
  createBaselineNeed,
  createExceptionBaseline,
  partialAssessmentsOf,
  createUpgradeTouchedSet,
  unmeasuredOf,
} from "./measurement.ts";

const REPO_ROOT = "/repo";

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

const AUDIT = "walker" as const;

const LEGACY_FILE = "src/legacy.ts";

const FACTORY_FILE = "src/factory.ts";

const LEGACY_SOURCE_FILE = ".constitution-authorised-locations/cd-14.json";

const createCarveOutFixtures = (request: {
  readonly classSyntax: ClauseAddress;
  readonly legacyFile: RepoPath;
}) => {
  const fileCarveOut: ExceptionRecord = {
    kind: "file-carve-out",
    clause: request.classSyntax,
    mechanism: AUDIT,
    file: request.legacyFile,
    reason: "legacy class awaiting paydown",
    whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
  };

  const reasonOnlyCarveOut: ExceptionRecord = {
    kind: "file-carve-out",
    clause: request.classSyntax,
    mechanism: AUDIT,
    file: request.legacyFile,
    reason: "legacy class awaiting paydown",
  };

  return { fileCarveOut, reasonOnlyCarveOut };
};

const createClauseWideCarveOut = (request: {
  readonly classSyntax: ClauseAddress;
}): ExceptionRecord => ({
  kind: "clause-wide-carve-out",
  clause: request.classSyntax,
  mechanism: AUDIT,
  reason: "class syntax carved out during migration",
  whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
});

const createLocationFixtures = (request: {
  readonly classSyntax: ClauseAddress;
  readonly factoryFile: RepoPath;
}) => {
  const authorisedLocation: ExceptionRecord = {
    kind: "authorised-location",
    clause: request.classSyntax,
    mechanism: AUDIT,
    file: request.factoryFile,
    reason: "the wrapping factory for the library",
    whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
  };

  const reasonOnlyLocation: ExceptionRecord = {
    kind: "authorised-location",
    clause: request.classSyntax,
    mechanism: AUDIT,
    file: request.factoryFile,
    reason: "the wrapping factory for the library",
  };

  const importedLocation: ExceptionRecord = {
    kind: "authorised-location",
    clause: request.classSyntax,
    mechanism: AUDIT,
    file: request.factoryFile,
    reason: "the wrapping factory for the library",
    provenance: {
      kind: "existing-authorisation",
      source: ".constitution-authorised-locations/cd-14.json#0",
    },
  };

  const legacyChainLocation: ExceptionRecord = {
    kind: "authorised-location",
    clause: request.classSyntax,
    mechanism: AUDIT,
    file: request.factoryFile,
    reason: "the wrapping factory for the library",
    whyChain: LEGACY_WHY_CHAIN,
  };

  return { authorisedLocation, reasonOnlyLocation, importedLocation, legacyChainLocation };
};

const CARVE_OUT_ENTRY: StructuralExceptionEntry = {
  kind: "file-carve-out",
  clause: "CD-14#class-syntax",
  file: "src/legacy.ts",
  reason: "legacy class awaiting paydown",
  whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
};

const IMPORTED_LOCATION_ENTRY: StructuralExceptionEntry = {
  kind: "authorised-location",
  clause: "CD-14#class-syntax",
  file: "src/factory.ts",
  reason: "the wrapping factory for the library",
  provenance: {
    kind: "existing-authorisation",
    source: ".constitution-authorised-locations/cd-14.json#0",
  },
};

const LEGACY_CHAIN_ENTRY: StructuralExceptionEntry = {
  kind: "authorised-location",
  clause: "CD-14#class-syntax",
  file: "src/factory.ts",
  reason: "the wrapping factory for the library",
  whyChain: LEGACY_WHY_CHAIN,
};

const ENTRIES_FAILURE: FoundTreeFailure = {
  kind: "found-tree-records-unreadable",
  failure: {
    kind: "file-unreadable",
    path: "discipline-exceptions.json",
    detail: { kind: "parser-text", parser: "node", text: "EACCES" },
  },
};

const createSourceFailure = (file: RepoPath): FoundTreeFailure => ({
  kind: "found-tree-file-unreadable",
  file,
  detail: { kind: "parser-text", parser: "node", text: "EISDIR" },
});

const UNMEASURED_NOT_GIVEN = { measured: "no", base: { state: "not-given" } } as const;

const UNMEASURED_GIT_FAILED = {
  measured: "no",
  base: {
    state: "git-failed",
    revision: "main",
    failure: {
      kind: "git-failed",
      command: "git ls-tree",
      fault: { kind: "parser-text", parser: "git", text: "fatal: not a tree object" },
    },
  },
} as const;

const MEASURED_NOTHING_TOUCHED: TouchedSet = { measured: "yes", paths: new Set() };

const MEASURED_BASELINE: ExceptionBaseline = {
  measured: "yes",
  entriesAtBase: [],
  sourceTextsAtBase: new Map(),
  basePathOfRenamed: new Map(),
};

const createAnsweringFoundTree = (
  answer: ReturnType<FoundTreeTextPort["readText"]>,
): FoundTreeTextPort => ({
  readText: vi.fn<FoundTreeTextPort["readText"]>().mockReturnValue(answer),
});

const createAnsweringExceptions = (
  answer: ReturnType<FoundTreeExceptions["readAt"]>,
): FoundTreeExceptions => ({
  readAt: vi.fn<FoundTreeExceptions["readAt"]>().mockReturnValue(answer),
});

describe("unmeasuredOf", () => {
  it("lists forfeiture-unmeasured when no base revision is given and a file carve-out exists", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const legacyFile = createRepoPath(LEGACY_FILE);
    assert(legacyFile.outcome === "ok");
    const carveOuts = createCarveOutFixtures({
      classSyntax: classSyntax.value,
      legacyFile: legacyFile.value,
    });

    const unmeasured = unmeasuredOf({
      touched: UNMEASURED_NOT_GIVEN,
      exceptionBaseline: MEASURED_BASELINE,
      records: [carveOuts.fileCarveOut],
    });

    expect(unmeasured).toEqual([{ kind: "forfeiture-unmeasured", base: { state: "not-given" } }]);
  });

  it("lists forfeiture-unmeasured with git's message when git cannot measure the change set and a file carve-out exists", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const legacyFile = createRepoPath(LEGACY_FILE);
    assert(legacyFile.outcome === "ok");
    const carveOuts = createCarveOutFixtures({
      classSyntax: classSyntax.value,
      legacyFile: legacyFile.value,
    });

    const unmeasured = unmeasuredOf({
      touched: UNMEASURED_GIT_FAILED,
      exceptionBaseline: MEASURED_BASELINE,
      records: [carveOuts.fileCarveOut],
    });

    expect(unmeasured).toEqual([
      {
        kind: "forfeiture-unmeasured",
        base: {
          state: "git-failed",
          revision: "main",
          failure: {
            kind: "git-failed",
            command: "git ls-tree",
            fault: { kind: "parser-text", parser: "git", text: "fatal: not a tree object" },
          },
        },
      },
    ]);
  });

  it("lists forfeiture-unmeasured for a reason-only file carve-out", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const legacyFile = createRepoPath(LEGACY_FILE);
    assert(legacyFile.outcome === "ok");
    const carveOuts = createCarveOutFixtures({
      classSyntax: classSyntax.value,
      legacyFile: legacyFile.value,
    });

    const unmeasured = unmeasuredOf({
      touched: UNMEASURED_NOT_GIVEN,
      exceptionBaseline: MEASURED_BASELINE,
      records: [carveOuts.reasonOnlyCarveOut],
    });

    expect(unmeasured).toEqual([{ kind: "forfeiture-unmeasured", base: { state: "not-given" } }]);
  });

  it("lists nothing when the change set is unmeasured and no file carve-out exists", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const factoryFile = createRepoPath(FACTORY_FILE);
    assert(factoryFile.outcome === "ok");
    const locations = createLocationFixtures({
      classSyntax: classSyntax.value,
      factoryFile: factoryFile.value,
    });
    const clauseWideCarveOut = createClauseWideCarveOut({ classSyntax: classSyntax.value });

    const unmeasured = unmeasuredOf({
      touched: UNMEASURED_NOT_GIVEN,
      exceptionBaseline: MEASURED_BASELINE,
      records: [locations.authorisedLocation, locations.reasonOnlyLocation, clauseWideCarveOut],
    });

    expect(unmeasured).toEqual([]);
  });

  it("lists nothing when the change set is measured and a file carve-out exists", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const legacyFile = createRepoPath(LEGACY_FILE);
    assert(legacyFile.outcome === "ok");
    const carveOuts = createCarveOutFixtures({
      classSyntax: classSyntax.value,
      legacyFile: legacyFile.value,
    });

    const unmeasured = unmeasuredOf({
      touched: MEASURED_NOTHING_TOUCHED,
      exceptionBaseline: MEASURED_BASELINE,
      records: [carveOuts.fileCarveOut],
    });

    expect(unmeasured).toEqual([]);
  });

  it("lists no forfeiture-unmeasured when forfeiture is assessed elsewhere", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const legacyFile = createRepoPath(LEGACY_FILE);
    assert(legacyFile.outcome === "ok");
    const carveOuts = createCarveOutFixtures({
      classSyntax: classSyntax.value,
      legacyFile: legacyFile.value,
    });

    const unmeasured = unmeasuredOf({
      touched: { measured: "elsewhere" },
      exceptionBaseline: MEASURED_BASELINE,
      records: [carveOuts.fileCarveOut],
    });

    expect(unmeasured).toEqual([]);
  });

  it("lists import-unmeasured when the exception baseline is unmeasured and an imported record exists", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const factoryFile = createRepoPath(FACTORY_FILE);
    assert(factoryFile.outcome === "ok");
    const locations = createLocationFixtures({
      classSyntax: classSyntax.value,
      factoryFile: factoryFile.value,
    });

    const unmeasured = unmeasuredOf({
      touched: MEASURED_NOTHING_TOUCHED,
      exceptionBaseline: UNMEASURED_GIT_FAILED,
      records: [locations.importedLocation],
    });

    expect(unmeasured).toEqual([
      {
        kind: "import-unmeasured",
        base: {
          state: "git-failed",
          revision: "main",
          failure: {
            kind: "git-failed",
            command: "git ls-tree",
            fault: { kind: "parser-text", parser: "git", text: "fatal: not a tree object" },
          },
        },
      },
    ]);
  });

  it("lists legacy-chain-unmeasured when the exception baseline is unmeasured and a record holds a legacy chain", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const factoryFile = createRepoPath(FACTORY_FILE);
    assert(factoryFile.outcome === "ok");
    const locations = createLocationFixtures({
      classSyntax: classSyntax.value,
      factoryFile: factoryFile.value,
    });

    const unmeasured = unmeasuredOf({
      touched: MEASURED_NOTHING_TOUCHED,
      exceptionBaseline: UNMEASURED_NOT_GIVEN,
      records: [locations.legacyChainLocation],
    });

    expect(unmeasured).toEqual([{ kind: "legacy-chain-unmeasured", base: { state: "not-given" } }]);
  });

  it("lists no import or legacy-chain kind when the exception baseline is measured", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const factoryFile = createRepoPath(FACTORY_FILE);
    assert(factoryFile.outcome === "ok");
    const locations = createLocationFixtures({
      classSyntax: classSyntax.value,
      factoryFile: factoryFile.value,
    });

    const unmeasured = unmeasuredOf({
      touched: MEASURED_NOTHING_TOUCHED,
      exceptionBaseline: MEASURED_BASELINE,
      records: [locations.importedLocation, locations.legacyChainLocation],
    });

    expect(unmeasured).toEqual([]);
  });

  it("lists forfeiture, import and legacy-chain unmeasured together, in that order", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const paths = everyOk({
      entries: [LEGACY_FILE, FACTORY_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [legacyFile, factoryFile] = paths.value;
    const carveOuts = createCarveOutFixtures({
      classSyntax: classSyntax.value,
      legacyFile: legacyFile,
    });
    const locations = createLocationFixtures({
      classSyntax: classSyntax.value,
      factoryFile: factoryFile,
    });

    const unmeasured = unmeasuredOf({
      touched: UNMEASURED_NOT_GIVEN,
      exceptionBaseline: UNMEASURED_NOT_GIVEN,
      records: [locations.legacyChainLocation, locations.importedLocation, carveOuts.fileCarveOut],
    });

    expect(unmeasured).toEqual([
      { kind: "forfeiture-unmeasured", base: { state: "not-given" } },
      { kind: "import-unmeasured", base: { state: "not-given" } },
      { kind: "legacy-chain-unmeasured", base: { state: "not-given" } },
    ]);
  });

  it("lists import and legacy-chain unmeasured when forfeiture is assessed elsewhere", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const paths = everyOk({
      entries: [LEGACY_FILE, FACTORY_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [legacyFile, factoryFile] = paths.value;
    const carveOuts = createCarveOutFixtures({
      classSyntax: classSyntax.value,
      legacyFile: legacyFile,
    });
    const locations = createLocationFixtures({
      classSyntax: classSyntax.value,
      factoryFile: factoryFile,
    });

    const unmeasured = unmeasuredOf({
      touched: { measured: "elsewhere" },
      exceptionBaseline: UNMEASURED_GIT_FAILED,
      records: [locations.importedLocation, locations.legacyChainLocation, carveOuts.fileCarveOut],
    });

    expect(unmeasured).toEqual([
      {
        kind: "import-unmeasured",
        base: {
          state: "git-failed",
          revision: "main",
          failure: {
            kind: "git-failed",
            command: "git ls-tree",
            fault: { kind: "parser-text", parser: "git", text: "fatal: not a tree object" },
          },
        },
      },
      {
        kind: "legacy-chain-unmeasured",
        base: {
          state: "git-failed",
          revision: "main",
          failure: {
            kind: "git-failed",
            command: "git ls-tree",
            fault: { kind: "parser-text", parser: "git", text: "fatal: not a tree object" },
          },
        },
      },
    ]);
  });
});

describe("createUpgradeTouchedSet", () => {
  it("finds nothing touched in the tree the upgrade found when forfeiture is assessed in this run", () => {
    const touched = createUpgradeTouchedSet({ assessment: { forfeiture: "this-run" } });

    expect(touched).toEqual({ measured: "yes", paths: new Set() });
  });

  it("is elsewhere when forfeiture is assessed elsewhere", () => {
    const touched = createUpgradeTouchedSet({ assessment: { forfeiture: "elsewhere" } });

    expect(touched).toEqual({ measured: "elsewhere" });
  });
});

describe("partialAssessmentsOf", () => {
  it("reports the file carve-outs it did not check for decay when forfeiture is assessed elsewhere", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const paths = everyOk({
      entries: [LEGACY_FILE, FACTORY_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [legacyFile, factoryFile] = paths.value;
    const carveOuts = createCarveOutFixtures({
      classSyntax: classSyntax.value,
      legacyFile: legacyFile,
    });
    const locations = createLocationFixtures({
      classSyntax: classSyntax.value,
      factoryFile: factoryFile,
    });
    const clauseWideCarveOut = createClauseWideCarveOut({ classSyntax: classSyntax.value });

    const assessments = partialAssessmentsOf({
      assessment: { forfeiture: "elsewhere" },
      records: [
        carveOuts.fileCarveOut,
        locations.authorisedLocation,
        carveOuts.reasonOnlyCarveOut,
        clauseWideCarveOut,
      ],
    });

    expect(assessments).toEqual([
      { concern: "forfeiture", assessedBy: "elsewhere", fileCarveOuts: 2 },
    ]);
  });

  it("reports forfeiture elsewhere with no file carve-outs when none exists", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const factoryFile = createRepoPath(FACTORY_FILE);
    assert(factoryFile.outcome === "ok");
    const locations = createLocationFixtures({
      classSyntax: classSyntax.value,
      factoryFile: factoryFile.value,
    });

    const assessments = partialAssessmentsOf({
      assessment: { forfeiture: "elsewhere" },
      records: [locations.authorisedLocation],
    });

    expect(assessments).toEqual([
      { concern: "forfeiture", assessedBy: "elsewhere", fileCarveOuts: 0 },
    ]);
  });

  it("reports no assessment when forfeiture is assessed in this run", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const legacyFile = createRepoPath(LEGACY_FILE);
    assert(legacyFile.outcome === "ok");
    const carveOuts = createCarveOutFixtures({
      classSyntax: classSyntax.value,
      legacyFile: legacyFile.value,
    });

    const assessments = partialAssessmentsOf({
      assessment: { forfeiture: "this-run" },
      records: [carveOuts.fileCarveOut],
    });

    expect(assessments).toEqual([]);
  });
});

const entriesReaderFinding = (request: {
  readonly imported: "present" | "absent";
  readonly sources: readonly RepoPath[];
}): Pick<ExceptionEntryParser, "importedEntriesIn" | "importSourcesOf"> => ({
  importedEntriesIn: vi
    .fn<ExceptionEntryParser["importedEntriesIn"]>()
    .mockReturnValue(request.imported),
  importSourcesOf: vi
    .fn<ExceptionEntryParser["importSourcesOf"]>()
    .mockReturnValue(request.sources),
});

const NOTHING_IMPORTED = entriesReaderFinding({ imported: "absent", sources: [] });

describe("createBaselineNeed", () => {
  it("settles on unmeasured when no entry is imported or holds a legacy chain", () => {
    const need = createBaselineNeed({
      exceptionEntryParser: NOTHING_IMPORTED,
      entries: [
        CARVE_OUT_ENTRY,
        {
          kind: "authorised-location",
          clause: "CD-14#class-syntax",
          file: "src/factory.ts",
          reason: "the wrapping factory for the library",
        },
      ],
    });

    expect(need).toEqual({
      kind: "settled",
      baseline: UNMEASURED_NOT_GIVEN,
    });
  });

  it("needs the records at the base and only the imported entries' sources", () => {
    const sourceFile = createRepoPath(LEGACY_SOURCE_FILE);
    assert(sourceFile.outcome === "ok");
    const exceptionEntryParser = entriesReaderFinding({
      imported: "present",
      sources: [sourceFile.value],
    });

    const need = createBaselineNeed({
      exceptionEntryParser,
      entries: [IMPORTED_LOCATION_ENTRY, CARVE_OUT_ENTRY],
    });
    const sourcesAskedOf = vi.mocked(exceptionEntryParser.importSourcesOf).mock.calls;

    expect({ need, sourcesAskedOf }).toEqual({
      need: { kind: "read-at-base", sources: [sourceFile.value] },
      sourcesAskedOf: [[{ entries: [IMPORTED_LOCATION_ENTRY, CARVE_OUT_ENTRY] }]],
    });
  });

  it("needs the records at the base and no source for a legacy chain", () => {
    const need = createBaselineNeed({
      exceptionEntryParser: NOTHING_IMPORTED,
      entries: [LEGACY_CHAIN_ENTRY],
    });

    expect(need).toEqual({ kind: "read-at-base", sources: [] });
  });
});

describe("readBaselineAtBase", () => {
  it("reads the entries and each source in the tree the upgrade found, keeping the sources present there", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sourceFile = createRepoPath(LEGACY_SOURCE_FILE);
    assert(sourceFile.outcome === "ok");
    const foundTree = createAnsweringFoundTree({
      outcome: "ok",
      value: { presence: "present-in-tree", text: "[]" },
    });
    const exceptions = createAnsweringExceptions({ outcome: "ok", value: [CARVE_OUT_ENTRY] });

    const baseline = readBaselineAtBase({
      reach: { repoRoot: repoRoot.value, foundTree, exceptions },
      sources: [sourceFile.value],
    });
    const readAt = vi.mocked(exceptions.readAt).mock.calls;
    const readText = vi.mocked(foundTree.readText).mock.calls;

    expect({ baseline, readAt, readText }).toEqual({
      baseline: {
        measured: "yes",
        entriesAtBase: [CARVE_OUT_ENTRY],
        sourceTextsAtBase: new Map([[sourceFile.value, "[]"]]),
        basePathOfRenamed: new Map(),
      },
      readAt: [[]],
      readText: [[{ repoRoot: repoRoot.value, file: sourceFile.value }]],
    });
  });

  it("leaves out a source the tree does not hold", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sourceFile = createRepoPath(LEGACY_SOURCE_FILE);
    assert(sourceFile.outcome === "ok");

    const baseline = readBaselineAtBase({
      reach: {
        repoRoot: repoRoot.value,
        foundTree: createAnsweringFoundTree({
          outcome: "ok",
          value: { presence: "absent-from-tree" },
        }),
        exceptions: createAnsweringExceptions({ outcome: "ok", value: [] }),
      },
      sources: [sourceFile.value],
    });

    expect(baseline).toEqual({
      measured: "yes",
      entriesAtBase: [],
      sourceTextsAtBase: new Map(),
      basePathOfRenamed: new Map(),
    });
  });

  it("is measured from the entries alone when there is no source to read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const foundTree: FoundTreeTextPort = { readText: vi.fn<FoundTreeTextPort["readText"]>() };

    const baseline = readBaselineAtBase({
      reach: {
        repoRoot: repoRoot.value,
        foundTree,
        exceptions: createAnsweringExceptions({ outcome: "ok", value: [LEGACY_CHAIN_ENTRY] }),
      },
      sources: [],
    });
    const readText = vi.mocked(foundTree.readText).mock.calls;

    expect({ baseline, readText }).toEqual({
      baseline: {
        measured: "yes",
        entriesAtBase: [LEGACY_CHAIN_ENTRY],
        sourceTextsAtBase: new Map(),
        basePathOfRenamed: new Map(),
      },
      readText: [],
    });
  });

  it("is unmeasured with the failure's message, naming the found tree, when the entries cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sourceFile = createRepoPath(LEGACY_SOURCE_FILE);
    assert(sourceFile.outcome === "ok");

    const baseline = readBaselineAtBase({
      reach: {
        repoRoot: repoRoot.value,
        foundTree: createAnsweringFoundTree({
          outcome: "ok",
          value: { presence: "absent-from-tree" },
        }),
        exceptions: createAnsweringExceptions({ outcome: "failed", error: ENTRIES_FAILURE }),
      },
      sources: [sourceFile.value],
    });

    expect(baseline).toEqual({
      measured: "no",
      base: {
        state: "found-tree-unreadable",
        failure: ENTRIES_FAILURE,
      },
    });
  });

  it("is unmeasured with the failure's message, naming the found tree, when a source cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sourceFile = createRepoPath(LEGACY_SOURCE_FILE);
    assert(sourceFile.outcome === "ok");
    const sourceFailure = createSourceFailure(sourceFile.value);

    const baseline = readBaselineAtBase({
      reach: {
        repoRoot: repoRoot.value,
        foundTree: createAnsweringFoundTree({ outcome: "failed", error: sourceFailure }),
        exceptions: createAnsweringExceptions({ outcome: "ok", value: [] }),
      },
      sources: [sourceFile.value],
    });

    expect(baseline).toEqual({
      measured: "no",
      base: {
        state: "found-tree-unreadable",
        failure: sourceFailure,
      },
    });
  });

  it("reports the entries' failure, not a source's, when both cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sourceFile = createRepoPath(LEGACY_SOURCE_FILE);
    assert(sourceFile.outcome === "ok");
    const sourceFailure = createSourceFailure(sourceFile.value);

    const baseline = readBaselineAtBase({
      reach: {
        repoRoot: repoRoot.value,
        foundTree: createAnsweringFoundTree({ outcome: "failed", error: sourceFailure }),
        exceptions: createAnsweringExceptions({ outcome: "failed", error: ENTRIES_FAILURE }),
      },
      sources: [sourceFile.value],
    });

    expect(baseline).toEqual({
      measured: "no",
      base: {
        state: "found-tree-unreadable",
        failure: ENTRIES_FAILURE,
      },
    });
  });
});

describe("createExceptionBaseline", () => {
  it("is the baseline read in the tree the upgrade found when one is needed", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sourceFile = createRepoPath(LEGACY_SOURCE_FILE);
    assert(sourceFile.outcome === "ok");

    const baseline = createExceptionBaseline({
      reach: {
        repoRoot: repoRoot.value,
        foundTree: createAnsweringFoundTree({
          outcome: "ok",
          value: { presence: "present-in-tree", text: "[]" },
        }),
        exceptions: createAnsweringExceptions({ outcome: "ok", value: [] }),
      },
      exceptionEntryParser: entriesReaderFinding({
        imported: "present",
        sources: [sourceFile.value],
      }),
      entries: [IMPORTED_LOCATION_ENTRY],
    });

    expect(baseline).toEqual({
      measured: "yes",
      entriesAtBase: [],
      sourceTextsAtBase: new Map([[sourceFile.value, "[]"]]),
      basePathOfRenamed: new Map(),
    });
  });

  it("is the settled baseline, reading nothing, when none is needed", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const unaskedExceptions: FoundTreeExceptions = {
      readAt: vi.fn<FoundTreeExceptions["readAt"]>(),
    };
    const unaskedFoundTree: FoundTreeTextPort = {
      readText: vi.fn<FoundTreeTextPort["readText"]>(),
    };

    const baseline = createExceptionBaseline({
      reach: {
        repoRoot: repoRoot.value,
        foundTree: unaskedFoundTree,
        exceptions: unaskedExceptions,
      },
      exceptionEntryParser: NOTHING_IMPORTED,
      entries: [CARVE_OUT_ENTRY],
    });

    expect(baseline).toEqual(UNMEASURED_NOT_GIVEN);
  });
});
