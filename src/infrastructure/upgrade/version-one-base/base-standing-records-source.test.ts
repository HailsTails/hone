import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { GitPort } from "../../../application/ports/git-port.ts";
import type {
  CreateExceptionBaseReader,
  ExceptionBaseReader,
} from "../../../application/ports/records/exception-repository.ts";
import type { RecordsSource } from "../../../application/ports/records/records-source.ts";
import {
  createRuleContent,
  type RuleSetContent,
} from "../../../domain/language-layer/rule-content.ts";
import type {
  Check,
  Engine,
  Principle,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsDocument } from "../../../domain/records/hone-records/hone-record.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import type { GitFailure } from "../../../domain/repository/git-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { TeamRuleSet, ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { RuleSetName } from "../../../domain/rule-set/identifier-types.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/selection/selection-file.ts";
import {
  createCarriedBase,
  createCarriedStanding,
} from "../../hone-records-folder/reading/carried-standing.ts";
import { createPathPort } from "../../node/path-port.ts";
import {
  createBaseStandingDocuments,
  createVersionOneAwareRecordsSource,
} from "./base-standing-records-source.ts";
import type { VersionOneEntries } from "./version-one-entries.ts";

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

const DEBT: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const AUTHORISED_LOCATION: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const WALKER: Engine = { name: "walker" };

const ESLINT: Engine = { name: "eslint" };

const LOOP_KEYWORD: Symptom = {
  ruleSet: "hone",
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const REBINDING: Symptom = { ...LOOP_KEYWORD, name: "rebinding", title: "Rebinding" };

const LOOP_KEYWORD_LOOPS: Check = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  engines: [WALKER, ESLINT],
  forms: [],
  findingSpecifics: [],
};

const SETTINGS_CATALOGUE: SymptomCatalogue = {
  principles: [NO_HIDDEN_EFFECTS],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION, DEBT],
  symptoms: [LOOP_KEYWORD, REBINDING],
  reviewOnlyChecks: [],
  checks: [
    LOOP_KEYWORD_LOOPS,
    {
      name: "test-body",
      symptom: LOOP_KEYWORD,
      page: "loop-keyword/test-body.md",
      engines: [WALKER],
      forms: [{ name: "a-for-loop", fix: "Write out each case the loop would visit." }],
      findingSpecifics: [],
    },
    {
      name: "test-body",
      symptom: REBINDING,
      page: "rebinding/test-body.md",
      engines: [WALKER],
      forms: [
        {
          name: "a-let",
          fix: "A reassigned local makes the test depend on hidden state. Keep the expected values fixed and assert the interaction you need to observe.",
        },
      ],
      findingSpecifics: [],
    },
  ],
  namedBans: [],
};

const LOOP_KEYWORD_AUTHORISED = "hone-records/authorised-locations/loop-keyword.json";

const REBINDING_AUTHORISED = "hone-records/authorised-locations/rebinding.json";

const LOOPS_ENTRY = {
  kind: "authorised-location",
  clause: "CD-15#loops",
  file: "src/a.ts",
  reason: "kept",
} as const;

const TEST_BODY_ENTRY = {
  kind: "authorised-location",
  clause: "CD-27#test-body-logic",
  file: "src/a.ts",
  reason: "the tests need it",
} as const;

const LOOPS_DOCUMENT = {
  file: LOOP_KEYWORD_AUTHORISED,
  document: {
    version: 2,
    records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: LOOPS_ENTRY }],
  },
} as const satisfies Omit<RecordsDocument, "file"> & { readonly file: string };

const NO_DOCUMENTS = { outcome: "ok", value: { documents: [], unmapped: [] } } as const;

const createEntriesAtBase = (request: {
  readonly read: ReturnType<VersionOneEntries<GitFailure>["atBase"]>;
}): VersionOneEntries<GitFailure> => ({
  atBase: vi.fn<VersionOneEntries<GitFailure>["atBase"]>().mockReturnValue(request.read),
  selectionAtBase: vi
    .fn<VersionOneEntries<GitFailure>["selectionAtBase"]>()
    .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-base" } }),
});

const HONE_RECORDS = "hone-records";

const HONE_NAMES_TEXT =
  '{"version":1,"clauses":[{"clause":"CD-27#test-body-logic","sight":{"kind":"symptom-by-form","forms":[{"form":"a-for-loop","symptom":"loop-keyword"},{"form":"a-let","symptom":"rebinding"}]},"checks":["loop-keyword#test-body","rebinding#test-body"],"anchor":{"kind":"file"}},{"clause":"CD-15#loops","sight":{"kind":"one-symptom","symptom":"loop-keyword"},"checks":["loop-keyword#loops"],"anchor":{"kind":"file"}},{"clause":"CD-13#layering","sight":{"kind":"one-symptom","symptom":"rebinding"},"checks":[]}],"recordKinds":{}}';

const createFolderReading = (request: {
  readonly installRoot: AbsolutePath;
  readonly repoRoot: AbsolutePath;
  readonly catalogues: readonly RuleSetContent<Check>[];
  readonly namesText: string;
}) => ({
  fileText: {
    exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
    read: vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: request.namesText }),
  },
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
  installRoot: request.installRoot,
  repoRoot: request.repoRoot,
  content: createRuleContent({ catalogues: request.catalogues }),
});

const createToolFolder = (request: {
  readonly installRoot: AbsolutePath;
  readonly repoRoot: AbsolutePath;
  readonly catalogue: SymptomCatalogue;
}) =>
  createFolderReading({
    installRoot: request.installRoot,
    repoRoot: request.repoRoot,
    catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: request.catalogue }],
    namesText: HONE_NAMES_TEXT,
  });

const readAtBaseHolding = (request: {
  readonly installRoot: AbsolutePath;
  readonly repoRoot: AbsolutePath;
  readonly recordsFolder: RepoPath;
  readonly entries: ReturnType<VersionOneEntries<GitFailure>["atBase"]>;
  readonly base: ReturnType<RecordsSource["readAt"]>;
}) =>
  createBaseStandingDocuments({
    recordsFolder: request.recordsFolder,
    base: request.base,
    entries: createEntriesAtBase({ read: request.entries }),
    folder: createToolFolder({
      installRoot: request.installRoot,
      repoRoot: request.repoRoot,
      catalogue: SETTINGS_CATALOGUE,
    }),
  });

const readAtEmptyBase = (request: {
  readonly installRoot: AbsolutePath;
  readonly repoRoot: AbsolutePath;
  readonly recordsFolder: RepoPath;
  readonly entries: ReturnType<VersionOneEntries<GitFailure>["atBase"]>;
}) =>
  readAtBaseHolding({
    installRoot: request.installRoot,
    repoRoot: request.repoRoot,
    recordsFolder: request.recordsFolder,
    entries: request.entries,
    base: NO_DOCUMENTS,
  });

describe("createBaseStandingDocuments writing the records the base's version 1 entries would have become", () => {
  it("writes the base's carried authorised locations and debt in the handed folder", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const carveOut = { ...LOOPS_ENTRY, kind: "file-carve-out" } as const;
    const entries = createEntriesAtBase({
      read: {
        outcome: "ok",
        value: [
          { entry: LOOPS_ENTRY, carried: LOOPS_ENTRY },
          { entry: carveOut, carried: carveOut },
        ],
      },
    });

    const read = createBaseStandingDocuments({
      recordsFolder: recordsFolder.value,
      base: NO_DOCUMENTS,
      entries,
      folder: createToolFolder({
        installRoot: installRoot.value,
        repoRoot: repoRoot.value,
        catalogue: SETTINGS_CATALOGUE,
      }),
    });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "config/records/authorised-locations/loop-keyword.json",
            document: {
              version: 2,
              records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: LOOPS_ENTRY }],
            },
          },
          {
            file: "config/records/debt/loop-keyword.json",
            document: {
              version: 2,
              records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: carveOut }],
            },
          },
        ],
        unmapped: [],
      },
    });
  });

  it("writes an authorised location as a record at the one check of its clause, carrying the entry word for word", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const read = readAtEmptyBase({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: { outcome: "ok", value: [{ entry: LOOPS_ENTRY, carried: LOOPS_ENTRY }] },
    });

    expect(read).toEqual({
      outcome: "ok",
      value: { documents: [LOOPS_DOCUMENT], unmapped: [] },
    });
  });

  it("writes an authorised location of a two-check clause as a record at each of its checks, in the file of each check's symptom", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const read = readAtEmptyBase({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: { outcome: "ok", value: [{ entry: TEST_BODY_ENTRY, carried: TEST_BODY_ENTRY }] },
    });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: LOOP_KEYWORD_AUTHORISED,
            document: {
              version: 2,
              records: [
                { answers: "loop-keyword#test-body", file: "src/a.ts", carried: TEST_BODY_ENTRY },
              ],
            },
          },
          {
            file: REBINDING_AUTHORISED,
            document: {
              version: 2,
              records: [
                { answers: "rebinding#test-body", file: "src/a.ts", carried: TEST_BODY_ENTRY },
              ],
            },
          },
        ],
        unmapped: [],
      },
    });
  });

  it("writes nothing at the checks of another clause, so a record there finds nothing at the base to match", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const read = readAtEmptyBase({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: { outcome: "ok", value: [{ entry: LOOPS_ENTRY, carried: LOOPS_ENTRY }] },
    });

    expect(read).toEqual({
      outcome: "ok",
      value: { documents: [LOOPS_DOCUMENT], unmapped: [] },
    });
  });

  it("writes the record at the entry's own file, so a record at another file finds nothing at the base to match", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const records = readAtEmptyBase({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: {
        outcome: "ok",
        value: [
          {
            entry: { ...LOOPS_ENTRY, file: "src/b.ts" },
            carried: { ...LOOPS_ENTRY, file: "src/b.ts" },
          },
        ],
      },
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: LOOP_KEYWORD_AUTHORISED,
            document: {
              version: 2,
              records: [
                {
                  answers: "loop-keyword#loops",
                  file: "src/b.ts",
                  carried: { ...LOOPS_ENTRY, file: "src/b.ts" },
                },
              ],
            },
          },
        ],
        unmapped: [],
      },
    });
  });

  it("writes one record for each entry the base held, in the order they were read", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const records = readAtEmptyBase({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: {
        outcome: "ok",
        value: [
          { entry: LOOPS_ENTRY, carried: LOOPS_ENTRY },
          {
            entry: { ...LOOPS_ENTRY, file: "src/b.ts" },
            carried: { ...LOOPS_ENTRY, file: "src/b.ts" },
          },
        ],
      },
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: LOOP_KEYWORD_AUTHORISED,
            document: {
              version: 2,
              records: [
                { answers: "loop-keyword#loops", file: "src/a.ts", carried: LOOPS_ENTRY },
                {
                  answers: "loop-keyword#loops",
                  file: "src/b.ts",
                  carried: { ...LOOPS_ENTRY, file: "src/b.ts" },
                },
              ],
            },
          },
        ],
        unmapped: [],
      },
    });
  });

  it("writes a file carve-out as a debt record at each check of its clause, in the debt file of the check's symptom", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const carveOut = {
      kind: "file-carve-out",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "legacy loop",
      provenance: { kind: "inherited-debt", source: "old", decision: "keep" },
    } as const;

    const read = readAtEmptyBase({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: { outcome: "ok", value: [{ entry: carveOut, carried: carveOut }] },
    });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/debt/loop-keyword.json",
            document: {
              version: 2,
              records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: carveOut }],
            },
          },
        ],
        unmapped: [],
      },
    });
  });

  it("writes nothing for a clause-wide carve-out", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const records = readAtEmptyBase({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: {
        outcome: "ok",
        value: [
          {
            entry: {
              kind: "clause-wide-carve-out",
              clause: "CD-15#loops",
              reason: "generated",
              whyChain: "kept",
            },
            carried: {
              kind: "clause-wide-carve-out",
              clause: "CD-15#loops",
              reason: "generated",
              whyChain: "kept",
            },
          },
        ],
      },
    });

    expect(records).toEqual(NO_DOCUMENTS);
  });

  it("keeps an authorised location whose clause has no check in the catalogue as unmapped, writing no record for it", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const records = readAtEmptyBase({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: {
        outcome: "ok",
        value: [
          {
            entry: { ...LOOPS_ENTRY, clause: "CD-99#unknown" },
            carried: { ...LOOPS_ENTRY, clause: "CD-99#unknown" },
          },
        ],
      },
    });

    expect(records).toEqual({
      outcome: "ok",
      value: { documents: [], unmapped: [{ ...LOOPS_ENTRY, clause: "CD-99#unknown" }] },
    });
  });

  it("keeps an authorised location at a check whose symptom no catalogue holds as unmapped", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const symptomUnheldCatalogue: SymptomCatalogue = {
      ...SETTINGS_CATALOGUE,
      symptoms: [REBINDING],
      checks: [LOOP_KEYWORD_LOOPS],
    };

    const read = createBaseStandingDocuments({
      recordsFolder: honeRecords.value,
      base: NO_DOCUMENTS,
      entries: createEntriesAtBase({
        read: { outcome: "ok", value: [{ entry: LOOPS_ENTRY, carried: LOOPS_ENTRY }] },
      }),
      folder: createToolFolder({
        installRoot: installRoot.value,
        repoRoot: repoRoot.value,
        catalogue: symptomUnheldCatalogue,
      }),
    });

    expect(read).toEqual({ outcome: "ok", value: { documents: [], unmapped: [LOOPS_ENTRY] } });
  });

  it("keeps an authorised location or file carve-out whose clause or file does not parse as unmapped", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const records = readAtEmptyBase({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: {
        outcome: "ok",
        value: [
          {
            entry: { ...LOOPS_ENTRY, clause: "not a clause" },
            carried: { ...LOOPS_ENTRY, clause: "not a clause" },
          },
          {
            entry: { ...LOOPS_ENTRY, file: "/absolute.ts" },
            carried: { ...LOOPS_ENTRY, file: "/absolute.ts" },
          },
          {
            entry: { ...LOOPS_ENTRY, kind: "file-carve-out", clause: "not a clause" },
            carried: { ...LOOPS_ENTRY, kind: "file-carve-out", clause: "not a clause" },
          },
        ],
      },
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        documents: [],
        unmapped: [
          { ...LOOPS_ENTRY, clause: "not a clause" },
          { ...LOOPS_ENTRY, file: "/absolute.ts" },
          { ...LOOPS_ENTRY, kind: "file-carve-out", clause: "not a clause" },
        ],
      },
    });
  });

  it("still writes the entries that map when another entry of the base does not", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const records = readAtEmptyBase({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: {
        outcome: "ok",
        value: [
          {
            entry: { ...LOOPS_ENTRY, clause: "CD-99#unknown" },
            carried: { ...LOOPS_ENTRY, clause: "CD-99#unknown" },
          },
          { entry: LOOPS_ENTRY, carried: LOOPS_ENTRY },
        ],
      },
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        documents: [LOOPS_DOCUMENT],
        unmapped: [{ ...LOOPS_ENTRY, clause: "CD-99#unknown" }],
      },
    });
  });
});

describe("createBaseStandingDocuments beside the records the base already holds", () => {
  it("leaves a file the base already holds as a version 2 document as the base holds it", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");
    const loopKeywordAuthorised = createRepoPath(LOOP_KEYWORD_AUTHORISED);
    assert(loopKeywordAuthorised.outcome === "ok");
    const held: RecordsDocument = {
      file: loopKeywordAuthorised.value,
      document: { version: 2, records: [] },
    };

    const records = readAtBaseHolding({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: { outcome: "ok", value: [{ entry: LOOPS_ENTRY, carried: LOOPS_ENTRY }] },
      base: { outcome: "ok", value: { documents: [held], unmapped: [] } },
    });

    expect(records).toEqual({ outcome: "ok", value: { documents: [held], unmapped: [] } });
  });

  it("keeps the documents and unmapped entries the base already holds beside the written ones", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");
    const rebindingAuthorised = createRepoPath(REBINDING_AUTHORISED);
    assert(rebindingAuthorised.outcome === "ok");
    const held: RecordsDocument = {
      file: rebindingAuthorised.value,
      document: { version: 2, records: [] },
    };

    const records = readAtBaseHolding({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: {
        outcome: "ok",
        value: [
          { entry: LOOPS_ENTRY, carried: LOOPS_ENTRY },
          {
            entry: { ...LOOPS_ENTRY, clause: "CD-99#unknown" },
            carried: { ...LOOPS_ENTRY, clause: "CD-99#unknown" },
          },
        ],
      },
      base: { outcome: "ok", value: { documents: [held], unmapped: [TEST_BODY_ENTRY] } },
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        documents: [held, LOOPS_DOCUMENT],
        unmapped: [TEST_BODY_ENTRY, { ...LOOPS_ENTRY, clause: "CD-99#unknown" }],
      },
    });
  });

  it("fails as the source did when it cannot read the base, and reads no entries", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const records = readAtBaseHolding({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: { outcome: "ok", value: [{ entry: LOOPS_ENTRY, carried: LOOPS_ENTRY }] },
      base: {
        outcome: "failed",
        error: {
          kind: "git-failed",
          command: "git ls-tree",
          fault: { kind: "parser-text", parser: "git", text: "unknown revision" },
        },
      },
    });

    expect(records).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git ls-tree",
        fault: { kind: "parser-text", parser: "git", text: "unknown revision" },
      },
    });
  });

  it("fails with the git failure that stopped the version 1 entries being read at the base, never treating them as absent", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const records = readAtEmptyBase({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: {
        outcome: "failed",
        error: {
          kind: "git-failed",
          command: "git show",
          fault: { kind: "parser-text", parser: "git", text: "bad object" },
        },
      },
    });

    expect(records).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git show",
        fault: { kind: "parser-text", parser: "git", text: "bad object" },
      },
    });
  });
});

describe("createBaseStandingDocuments and what a carried record stands on", () => {
  const readStandingOnBase = (request: {
    readonly file: RepoPath;
    readonly entry: {
      readonly answers: string;
      readonly file: string;
      readonly note?: string;
      readonly carried: ReadonlyJsonValue;
    };
  }) =>
    createCarriedStanding({
      base: createCarriedBase({
        base: {
          measured: "yes",
          documents: [{ ...LOOPS_DOCUMENT, file: request.file }],
          unmapped: [],
        },
      }),
      file: request.file,
      entry: request.entry,
      carried: request.entry.carried,
    });

  it("establishes the record the upgrade wrote from the entry, on its check and its file", () => {
    const file = createRepoPath(LOOP_KEYWORD_AUTHORISED);
    assert(file.outcome === "ok");

    const standing = readStandingOnBase({
      file: file.value,
      entry: { answers: "loop-keyword#loops", file: "src/a.ts", carried: LOOPS_ENTRY },
    });

    expect(standing).toEqual({ outcome: "ok", value: { judgement: "established" } });
  });

  it("refuses the same entry carried on another check", () => {
    const file = createRepoPath(LOOP_KEYWORD_AUTHORISED);
    assert(file.outcome === "ok");

    const standing = readStandingOnBase({
      file: file.value,
      entry: { answers: "rebinding#test-body", file: "src/a.ts", carried: LOOPS_ENTRY },
    });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });

  it("refuses the same entry carried at another file", () => {
    const file = createRepoPath(LOOP_KEYWORD_AUTHORISED);
    assert(file.outcome === "ok");

    const standing = readStandingOnBase({
      file: file.value,
      entry: { answers: "loop-keyword#loops", file: "src/other.ts", carried: LOOPS_ENTRY },
    });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });

  it("refuses a debt record with a note the base never held, even on the entry's check and file", () => {
    const file = createRepoPath(LOOP_KEYWORD_AUTHORISED);
    assert(file.outcome === "ok");

    const standing = readStandingOnBase({
      file: file.value,
      entry: {
        answers: "loop-keyword#loops",
        file: "src/a.ts",
        note: "a new reason",
        carried: LOOPS_ENTRY,
      },
    });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });

  it("refuses the entry edited since the base", () => {
    const file = createRepoPath(LOOP_KEYWORD_AUTHORISED);
    assert(file.outcome === "ok");

    const standing = readStandingOnBase({
      file: file.value,
      entry: {
        answers: "loop-keyword#loops",
        file: "src/a.ts",
        carried: { ...LOOPS_ENTRY, reason: "edited" },
      },
    });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });
});

describe("createBaseStandingDocuments establishing the carried debt of the base's file carve-outs", () => {
  const CARVE_OUT = {
    kind: "file-carve-out",
    clause: "CD-15#loops",
    file: "src/a.ts",
    reason: "legacy loop",
    whyChain: ["a", "b", "c", "d", "e"],
  };

  const DEBT_FILE = "hone-records/debt/loop-keyword.json";

  const HEAD_DEBT = { answers: "loop-keyword#loops", file: "src/a.ts", carried: CARVE_OUT };

  const BASE_DEBT = {
    file: DEBT_FILE,
    document: { version: 2, records: [HEAD_DEBT] },
  } satisfies Omit<RecordsDocument, "file"> & { readonly file: string };

  const readStandingAtBase = (request: {
    readonly baseFile: RepoPath;
    readonly file: RepoPath;
    readonly entry: typeof HEAD_DEBT & { readonly note?: string };
  }) =>
    createCarriedStanding({
      base: createCarriedBase({
        base: {
          measured: "yes",
          documents: [{ ...BASE_DEBT, file: request.baseFile }],
          unmapped: [],
        },
      }),
      file: request.file,
      entry: request.entry,
      carried: request.entry.carried,
    });

  const CHANGED = { outcome: "failed", error: [{ kind: "carried-changed-since-base" }] };

  it("writes the base the debt record its own carve-out entry would have been carried as, in the debt file of the symptom", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const read = readAtEmptyBase({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: {
        outcome: "ok",
        value: [{ entry: { ...CARVE_OUT, kind: "file-carve-out" }, carried: CARVE_OUT }],
      },
    });

    expect(read).toEqual({
      outcome: "ok",
      value: { documents: [BASE_DEBT], unmapped: [] },
    });
  });

  it("reads a head debt record equal to it as established", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const standing = readStandingAtBase({
      baseFile: debtFile.value,
      file: debtFile.value,
      entry: HEAD_DEBT,
    });

    expect(standing).toEqual({
      outcome: "ok",
      value: { judgement: "established" },
    });
  });

  it("reads a head debt record with a note the base never held as changed since base", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const standing = readStandingAtBase({
      baseFile: debtFile.value,
      file: debtFile.value,
      entry: { ...HEAD_DEBT, note: "written at head" },
    });

    expect(standing).toEqual(CHANGED);
  });

  it("reads the same record filed as an authorised location as changed since base, the entry being a carve-out", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const loopKeywordAuthorised = createRepoPath(LOOP_KEYWORD_AUTHORISED);
    assert(loopKeywordAuthorised.outcome === "ok");

    const standing = readStandingAtBase({
      baseFile: debtFile.value,
      file: loopKeywordAuthorised.value,
      entry: HEAD_DEBT,
    });

    expect(standing).toEqual(CHANGED);
  });

  it("reads a head debt record whose carried entry was edited as changed since base", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const standing = readStandingAtBase({
      baseFile: debtFile.value,
      file: debtFile.value,
      entry: { ...HEAD_DEBT, carried: { ...CARVE_OUT, reason: "edited" } },
    });

    expect(standing).toEqual(CHANGED);
  });

  it("reads a whole-symptom head debt record as changed since base", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const standing = readStandingAtBase({
      baseFile: debtFile.value,
      file: debtFile.value,
      entry: { ...HEAD_DEBT, answers: "loop-keyword" },
    });

    expect(standing).toEqual(CHANGED);
  });

  it("leaves a debt file the base already holds as a version 2 document as the base holds it", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const held: RecordsDocument = { file: debtFile.value, document: { version: 2, records: [] } };

    const records = readAtBaseHolding({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      recordsFolder: honeRecords.value,
      entries: {
        outcome: "ok",
        value: [{ entry: { ...CARVE_OUT, kind: "file-carve-out" }, carried: CARVE_OUT }],
      },
      base: { outcome: "ok", value: { documents: [held], unmapped: [] } },
    });

    expect(records).toEqual({ outcome: "ok", value: { documents: [held], unmapped: [] } });
  });
});

describe("createBaseStandingDocuments reading Hone's own version 1 names", () => {
  it("keeps the entries as unmapped-unreadable when the names file does not parse, writing no record", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const read = createBaseStandingDocuments({
      recordsFolder: honeRecords.value,
      base: NO_DOCUMENTS,
      entries: createEntriesAtBase({
        read: { outcome: "ok", value: [{ entry: LOOPS_ENTRY, carried: LOOPS_ENTRY }] },
      }),
      folder: createFolderReading({
        installRoot: installRoot.value,
        repoRoot: repoRoot.value,
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: SETTINGS_CATALOGUE }],
        namesText: "{ not json",
      }),
    });

    expect(read).toEqual({ outcome: "ok", value: { documents: [], unmapped: [LOOPS_ENTRY] } });
  });
});

describe("createVersionOneAwareRecordsSource", () => {
  it("writes the version 1 entries of the base at the commit asked for, keeping the wrapped source's own read", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const selectionFile = createRepoPath("config/disciplines.json");
    assert(selectionFile.outcome === "ok");
    const baseReader: ExceptionBaseReader = {
      readAt: vi
        .fn<ExceptionBaseReader["readAt"]>()
        .mockReturnValue({ outcome: "ok", value: [LOOPS_ENTRY] }),
    };
    const createReader = vi.fn<CreateExceptionBaseReader>().mockReturnValue(baseReader);
    const wrapped: RecordsSource = {
      read: vi.fn<RecordsSource["read"]>(),
      readAt: vi.fn<RecordsSource["readAt"]>().mockReturnValue(NO_DOCUMENTS),
    };
    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-base" } });
    const createSource = createVersionOneAwareRecordsSource({
      recordsFolder: recordsFolder.value,
      selectionFile: selectionFile.value,
      recordsSourceOf: () => wrapped,
      createExceptionBaseReader: createReader,
    });
    const source = createSource({
      ...createToolFolder({
        installRoot: installRoot.value,
        repoRoot: repoRoot.value,
        catalogue: SETTINGS_CATALOGUE,
      }),
      directory: { list: vi.fn() },
      git: { textInBase },
      gitTree: { pathsAt: vi.fn() },
      repoRoot: repoRoot.value,
    });

    const read = source.readAt({ commit: commit.value });

    expect({ read, head: source.read }).toEqual({
      read: {
        outcome: "ok",
        value: {
          documents: [
            { ...LOOPS_DOCUMENT, file: "config/records/authorised-locations/loop-keyword.json" },
          ],
          unmapped: [],
        },
      },
      head: wrapped.read,
    });
  });

  it("reads the base at the commit asked for, from the source it wraps and the version 1 repository of the same root and git, under the records folder it is handed", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const selectionFile = createRepoPath("config/disciplines.json");
    assert(selectionFile.outcome === "ok");
    const baseReader: ExceptionBaseReader = {
      readAt: vi
        .fn<ExceptionBaseReader["readAt"]>()
        .mockReturnValue({ outcome: "ok", value: [LOOPS_ENTRY] }),
    };
    const createReader = vi.fn<CreateExceptionBaseReader>().mockReturnValue(baseReader);
    const wrapped: RecordsSource = {
      read: vi.fn<RecordsSource["read"]>(),
      readAt: vi.fn<RecordsSource["readAt"]>().mockReturnValue(NO_DOCUMENTS),
    };
    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-base" } });
    const createSource = createVersionOneAwareRecordsSource({
      recordsFolder: recordsFolder.value,
      selectionFile: selectionFile.value,
      recordsSourceOf: () => wrapped,
      createExceptionBaseReader: createReader,
    });
    const source = createSource({
      ...createToolFolder({
        installRoot: installRoot.value,
        repoRoot: repoRoot.value,
        catalogue: SETTINGS_CATALOGUE,
      }),
      directory: { list: vi.fn() },
      git: { textInBase },
      gitTree: { pathsAt: vi.fn() },
      repoRoot: repoRoot.value,
    });

    source.readAt({ commit: commit.value });
    const asked = {
      baseReaderFor: createReader.mock.calls,
      source: vi.mocked(wrapped.readAt).mock.calls,
      baseReader: vi.mocked(baseReader.readAt).mock.calls,
      git: textInBase.mock.calls,
    };

    expect(asked).toEqual({
      baseReaderFor: [[{ repoRoot: repoRoot.value }]],
      source: [[{ commit: commit.value }]],
      baseReader: [[{ commit: commit.value }]],
      git: [[{ repoRoot: repoRoot.value, commit: commit.value, file: "config/disciplines.json" }]],
    });
  });
});

describe("createBaseStandingDocuments carrying the outside parties the base's version 1 settings confined", () => {
  it("still writes the base's entries when its selection holds a clause the head removed", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const removed = createClauseAddress("CD-99#removed");
    assert(removed.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const read = createBaseStandingDocuments({
      recordsFolder: honeRecords.value,
      base: NO_DOCUMENTS,
      entries: {
        atBase: vi.fn<VersionOneEntries<GitFailure>["atBase"]>().mockReturnValue({
          outcome: "ok",
          value: [{ entry: LOOPS_ENTRY, carried: LOOPS_ENTRY }],
        }),
        selectionAtBase: vi.fn<VersionOneEntries<GitFailure>["selectionAtBase"]>().mockReturnValue({
          outcome: "ok",
          value: {
            presence: "present-in-base",
            selection: {
              version: 1,
              ruleSets: [],
              clauses: createMemberClauseIndex({
                members: [
                  { clause: loops.value, choice: { state: "run", mechanism: "walker" } },
                  { clause: removed.value, choice: { state: "run", mechanism: "walker" } },
                ],
              }),
              exclude: [],
              eslintConfigRoots: [],
              fileExceptionWhyChains: "required",
              reportOutput: "full",
              assessment: { forfeiture: "this-run" },
              clauseSettings: createMemberClauseIndex({ members: [] }),
              checkEditions: "pinned",
            },
          },
        }),
      },
      folder: createToolFolder({
        installRoot: installRoot.value,
        repoRoot: repoRoot.value,
        catalogue: SETTINGS_CATALOGUE,
      }),
    });

    expect(read).toEqual({ outcome: "ok", value: { documents: [LOOPS_DOCUMENT], unmapped: [] } });
  });

  it("gives a head record for a package the base did not confine nothing at the base to stand on", () => {
    const entry = {
      kind: "authorised-location",
      clause: "CD-19#import-boundaries",
      file: "src/ids.ts",
      reason: "wraps uuid",
    };
    const file = createRepoPath(
      "hone-records/authorised-locations/outside-import-past-a-boundary.json",
    );
    assert(file.outcome === "ok");
    const base: RecordsDocument = {
      file: file.value,
      document: {
        version: 2,
        records: [
          {
            answers: "outside-import-past-a-boundary#import-or-require",
            file: "src/ids.ts",
            outsideParty: "uuid",
            carried: entry,
          },
          {
            answers: "outside-import-past-a-boundary#import-or-require",
            file: "src/ids.ts",
            outsideParty: "node:",
            carried: entry,
          },
        ],
      },
    };

    const standing = createCarriedStanding({
      base: createCarriedBase({ base: { measured: "yes", documents: [base], unmapped: [] } }),
      file: file.value,
      entry: {
        answers: "outside-import-past-a-boundary#import-or-require",
        file: "src/ids.ts",
        outsideParty: "zod",
        carried: entry,
      },
      carried: entry,
    });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });

  it("keeps an entry whose records all need a party as unmapped at a base whose disciplines.json is unreadable, never failing", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const outsideImport: Symptom = {
      ...LOOP_KEYWORD,
      name: "outside-import-past-a-boundary",
      correctUses: [
        {
          situation: "the adapter for that outside party",
          kind: AUTHORISED_LOCATION,
          binds: ["outside-party"],
        },
      ],
    };
    const entry = {
      kind: "authorised-location",
      clause: "CD-19#import-boundaries",
      file: "src/ids.ts",
      reason: "wraps uuid",
    } as const;

    const read = createBaseStandingDocuments({
      recordsFolder: honeRecords.value,
      base: NO_DOCUMENTS,
      entries: {
        ...createEntriesAtBase({ read: { outcome: "ok", value: [{ entry, carried: entry }] } }),
        selectionAtBase: vi
          .fn<VersionOneEntries<GitFailure>["selectionAtBase"]>()
          .mockReturnValue({ outcome: "ok", value: { presence: "unreadable-in-base" } }),
      },
      folder: createToolFolder({
        installRoot: installRoot.value,
        repoRoot: repoRoot.value,
        catalogue: {
          ...SETTINGS_CATALOGUE,
          symptoms: [outsideImport],
          checks: [
            {
              ...LOOP_KEYWORD_LOOPS,
              name: "import-or-require",
              symptom: outsideImport,
              page: "outside-import-past-a-boundary/import-or-require.md",
              findingSpecifics: ["outside-party"],
            },
          ],
        },
      }),
    });

    expect(read).toEqual({ outcome: "ok", value: { documents: [], unmapped: [entry] } });
  });
});

describe("createBaseStandingDocuments over a catalogue that holds a team's clauses beside Hone's", () => {
  const createTeamFixtures = (request: { readonly acme: TeamRuleSet }) => {
    const directConsole: Symptom = {
      ...LOOP_KEYWORD,
      ruleSet: request.acme,
      name: "direct-console",
      title: "Direct console",
    };

    const consoleCalls: Check = {
      name: "console-calls",
      symptom: directConsole,
      page: "direct-console/console-calls.md",
      engines: [WALKER],
      forms: [],
      findingSpecifics: [],
    };

    const draftCalls: Check = {
      ...consoleCalls,
      name: "draft-calls",
      page: "direct-console/draft-calls.md",
    };

    const catalogues: readonly RuleSetContent<Check>[] = [
      { ruleSet: TOOL_RULE_SET, catalogue: SETTINGS_CATALOGUE },
      {
        ruleSet: request.acme,
        catalogue: {
          principles: [],
          rules: [],
          cases: [],
          recipes: [],
          recordKinds: [],
          symptoms: [directConsole],
          reviewOnlyChecks: [],
          checks: [consoleCalls, draftCalls],
          namedBans: [],
        },
      },
    ];

    return { directConsole, catalogues };
  };

  const location = {
    kind: "authorised-location",
    clause: "acme/ACME-1#console-calls",
    file: "src/a.ts",
    reason: "the one place",
  } as const;

  const carveOut = {
    kind: "file-carve-out",
    clause: "acme/ACME-1#console-calls",
    file: "src/b.ts",
    reason: "legacy",
  } as const;

  const ACME_NAMES_TEXT =
    '{"version":1,"clauses":[{"clause":"acme/ACME-1#console-calls","sight":{"kind":"one-symptom","symptom":"direct-console"},"checks":["direct-console#console-calls"],"anchor":{"kind":"file"}},{"clause":"acme/ACME-1#draft-calls","sight":{"kind":"one-symptom","symptom":"direct-console"},"checks":["direct-console#draft-calls"],"anchor":{"kind":"file"}}],"recordKinds":{}}';

  const createAcmeSelection = (request: {
    readonly acme: RuleSetName;
    readonly consoleClause: ClauseAddress;
  }): ConsumerSelectionFile => ({
    version: 1,
    ruleSets: [[request.acme, { location: "repo-root" }]],
    clauses: createMemberClauseIndex({
      members: [{ clause: request.consoleClause, choice: { state: "run", mechanism: "walker" } }],
    }),
    exclude: [],
    eslintConfigRoots: [],
    fileExceptionWhyChains: "required",
    reportOutput: "full",
    assessment: { forfeiture: "this-run" },
    clauseSettings: createMemberClauseIndex({ members: [] }),
    checkEditions: "pinned",
  });

  const createEntriesUsingAcme = (request: {
    readonly read: ReturnType<VersionOneEntries<GitFailure>["atBase"]>;
    readonly selection: ConsumerSelectionFile;
  }): VersionOneEntries<GitFailure> => ({
    atBase: vi.fn<VersionOneEntries<GitFailure>["atBase"]>().mockReturnValue(request.read),
    selectionAtBase: vi.fn<VersionOneEntries<GitFailure>["selectionAtBase"]>().mockReturnValue({
      outcome: "ok",
      value: { presence: "present-in-base", selection: request.selection },
    }),
  });

  const createFolderReadingNames = (request: {
    readonly installRoot: AbsolutePath;
    readonly repoRoot: AbsolutePath;
    readonly catalogues: readonly RuleSetContent<Check>[];
    readonly honeNamesText: string;
    readonly acmeNamesText: string;
  }) => {
    const reading = createFolderReading({
      installRoot: request.installRoot,
      repoRoot: request.repoRoot,
      catalogues: request.catalogues,
      namesText: request.honeNamesText,
    });
    return {
      ...reading,
      fileText: {
        ...reading.fileText,
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: request.honeNamesText })
          .mockReturnValueOnce({ outcome: "ok", value: request.acmeNamesText }),
      },
    };
  };

  const locationFile = "hone-records/acme/authorised-locations/direct-console.json";

  it("holds a team's location and carve-out at the team's check, in the team's records folder, and Hone's location where it was", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const { catalogues } = createTeamFixtures({
      acme: { name: acme.value },
    });
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const read = createBaseStandingDocuments({
      recordsFolder: honeRecords.value,
      base: NO_DOCUMENTS,
      entries: createEntriesUsingAcme({
        read: {
          outcome: "ok",
          value: [
            { entry: location, carried: location },
            { entry: carveOut, carried: carveOut },
            { entry: LOOPS_ENTRY, carried: LOOPS_ENTRY },
          ],
        },
        selection: createAcmeSelection({ acme: acme.value, consoleClause: consoleClause.value }),
      }),
      folder: createFolderReadingNames({
        installRoot: installRoot.value,
        repoRoot: repoRoot.value,
        catalogues,
        honeNamesText: HONE_NAMES_TEXT,
        acmeNamesText: ACME_NAMES_TEXT,
      }),
    });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: locationFile,
            document: {
              version: 2,
              records: [
                { answers: "direct-console#console-calls", file: "src/a.ts", carried: location },
              ],
            },
          },
          LOOPS_DOCUMENT,
          {
            file: "hone-records/acme/debt/direct-console.json",
            document: {
              version: 2,
              records: [
                { answers: "direct-console#console-calls", file: "src/b.ts", carried: carveOut },
              ],
            },
          },
        ],
        unmapped: [],
      },
    });
  });

  it("still holds a team's location and carve-out at the team's check when Hone's own names file does not parse", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const { catalogues } = createTeamFixtures({ acme: { name: acme.value } });
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const read = createBaseStandingDocuments({
      recordsFolder: honeRecords.value,
      base: NO_DOCUMENTS,
      entries: createEntriesUsingAcme({
        read: {
          outcome: "ok",
          value: [
            { entry: location, carried: location },
            { entry: carveOut, carried: carveOut },
            { entry: LOOPS_ENTRY, carried: LOOPS_ENTRY },
          ],
        },
        selection: createAcmeSelection({ acme: acme.value, consoleClause: consoleClause.value }),
      }),
      folder: createFolderReadingNames({
        installRoot: installRoot.value,
        repoRoot: repoRoot.value,
        catalogues,
        honeNamesText: "{ not json",
        acmeNamesText: ACME_NAMES_TEXT,
      }),
    });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: locationFile,
            document: {
              version: 2,
              records: [
                { answers: "direct-console#console-calls", file: "src/a.ts", carried: location },
              ],
            },
          },
          {
            file: "hone-records/acme/debt/direct-console.json",
            document: {
              version: 2,
              records: [
                { answers: "direct-console#console-calls", file: "src/b.ts", carried: carveOut },
              ],
            },
          },
        ],
        unmapped: [LOOPS_ENTRY],
      },
    });
  });

  it("keeps a team's entries as unmapped when its checks name no clause, as when its names file is missing", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const { directConsole } = createTeamFixtures({ acme: { name: acme.value } });
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const unnamed: Check = {
      name: "console-calls",
      symptom: directConsole,
      page: "direct-console/console-calls.md",
      engines: [WALKER],
      forms: [],
      findingSpecifics: [],
    };

    const read = createBaseStandingDocuments({
      recordsFolder: honeRecords.value,
      base: NO_DOCUMENTS,
      entries: createEntriesAtBase({
        read: {
          outcome: "ok",
          value: [
            { entry: location, carried: location },
            { entry: carveOut, carried: carveOut },
          ],
        },
      }),
      folder: createToolFolder({
        installRoot: installRoot.value,
        repoRoot: repoRoot.value,
        catalogue: { ...SETTINGS_CATALOGUE, symptoms: [directConsole], checks: [unnamed] },
      }),
    });

    expect(read).toEqual({
      outcome: "ok",
      value: { documents: [], unmapped: [location, carveOut] },
    });
  });

  it("keeps only the team's entries as unmapped when the names file of a team rule set the base uses does not parse, still writing Hone's", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const { catalogues } = createTeamFixtures({
      acme: { name: acme.value },
    });
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");

    const read = createBaseStandingDocuments({
      recordsFolder: honeRecords.value,
      base: NO_DOCUMENTS,
      entries: createEntriesUsingAcme({
        read: {
          outcome: "ok",
          value: [
            { entry: location, carried: location },
            { entry: carveOut, carried: carveOut },
            { entry: LOOPS_ENTRY, carried: LOOPS_ENTRY },
          ],
        },
        selection: createAcmeSelection({ acme: acme.value, consoleClause: consoleClause.value }),
      }),
      folder: createFolderReadingNames({
        installRoot: installRoot.value,
        repoRoot: repoRoot.value,
        catalogues,
        honeNamesText: HONE_NAMES_TEXT,
        acmeNamesText: "{ not json",
      }),
    });

    expect(read).toEqual({
      outcome: "ok",
      value: { documents: [LOOPS_DOCUMENT], unmapped: [location, carveOut] },
    });
  });

  it.each<{
    readonly name: string;
    readonly file:
      | "hone-records/acme/authorised-locations/direct-console.json"
      | "hone-records/authorised-locations/direct-console.json";
    readonly entry: {
      readonly answers: string;
      readonly file: string;
      readonly outsideParty?: string;
      readonly carried: ReadonlyJsonValue;
    };
  }>([
    {
      name: "repointed alone to another check of the set",
      file: locationFile,
      entry: { answers: "direct-console#draft-calls", file: "src/a.ts", carried: location },
    },
    {
      name: "given an outside party the base did not confine",
      file: locationFile,
      entry: {
        answers: "direct-console#console-calls",
        file: "src/a.ts",
        outsideParty: "zod",
        carried: location,
      },
    },
    {
      name: "that is a carve-out filed among the authorised locations",
      file: locationFile,
      entry: { answers: "direct-console#console-calls", file: "src/b.ts", carried: carveOut },
    },
    {
      name: "filed in Hone's own records folder",
      file: "hone-records/authorised-locations/direct-console.json",
      entry: { answers: "direct-console#console-calls", file: "src/a.ts", carried: location },
    },
  ])("refuses a team's carried record $name", ({ file: fileText, entry }) => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const { catalogues } = createTeamFixtures({
      acme: { name: acme.value },
    });
    const honeRecords = createRepoPath(HONE_RECORDS);
    assert(honeRecords.outcome === "ok");
    const file = createRepoPath(fileText);
    assert(file.outcome === "ok");
    const base = createBaseStandingDocuments({
      recordsFolder: honeRecords.value,
      base: NO_DOCUMENTS,
      entries: createEntriesUsingAcme({
        read: {
          outcome: "ok",
          value: [
            { entry: location, carried: location },
            { entry: carveOut, carried: carveOut },
          ],
        },
        selection: createAcmeSelection({ acme: acme.value, consoleClause: consoleClause.value }),
      }),
      folder: createFolderReadingNames({
        installRoot: installRoot.value,
        repoRoot: repoRoot.value,
        catalogues,
        honeNamesText: HONE_NAMES_TEXT,
        acmeNamesText: ACME_NAMES_TEXT,
      }),
    });
    assert(base.outcome === "ok");

    const standing = createCarriedStanding({
      base: createCarriedBase({ base: { measured: "yes", ...base.value } }),
      file: file.value,
      entry,
      carried: entry.carried,
    });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });
});
