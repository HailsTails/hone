import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type {
  HeldRecords,
  RecordsSource,
} from "../../../application/ports/records/records-source.ts";
import type { WrittenRecordsDocument } from "../../../application/ports/records/written-records.ts";
import type { FoundTreeExceptions } from "../../../application/ports/upgrade/exception-repository.ts";
import type { FoundTreeRecordsSource } from "../../../application/ports/upgrade/found-tree-records-source.ts";
import type { FoundTreeTextPort } from "../../../application/ports/upgrade/found-tree-text.ts";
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
import type { StructuralExceptionEntry } from "../../../domain/records/upgrade/discipline-exceptions/exception-entry.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { createPathPort } from "../../node/path-port.ts";
import {
  createFoundTreeRecordsSource,
  createFoundTreeRecordsSourceFactory,
} from "./found-tree-records-source.ts";

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

const DEBT_KIND: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const AUTHORISED_LOCATION_KIND: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const WALKER: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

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

const REBINDING: Symptom = {
  ruleSet: "hone",
  name: "rebinding",
  title: "Rebinding",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const SETTINGS_CATALOGUE: SymptomCatalogue = {
  principles: [NO_HIDDEN_EFFECTS],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
  symptoms: [LOOP_KEYWORD, REBINDING],
  reviewOnlyChecks: [],
  checks: [
    {
      name: "loops",
      symptom: LOOP_KEYWORD,
      page: "loop-keyword/loops.md",
      engines: [WALKER, ESLINT_ENGINE],
      forms: [],
      findingSpecifics: [],
    },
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

const ENTRY = {
  kind: "authorised-location",
  clause: "CD-15#loops",
  file: "src/a.ts",
  reason: "kept",
} as const;

const AUTHORISED_DOCUMENT = {
  file: "hone-records/authorised-locations/loop-keyword.json",
  document: {
    version: 2,
    records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: ENTRY }],
  },
} satisfies Omit<WrittenRecordsDocument, "file"> & { readonly file: string };

const createFoundTreeExceptions = (): FoundTreeExceptions => ({
  readAt: vi.fn<FoundTreeExceptions["readAt"]>().mockReturnValue({ outcome: "ok", value: [ENTRY] }),
});

const NOTHING_HELD: HeldRecords = {
  documents: [],
  mapDocumentsToReading: vi.fn<HeldRecords["mapDocumentsToReading"]>(),
  mapEditToWritten: vi.fn<HeldRecords["mapEditToWritten"]>(),
};

const createRecordsSource = (held: HeldRecords): RecordsSource => ({
  read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: held }),
  readAt: vi.fn<RecordsSource["readAt"]>(),
});

const HONE_NAMES_TEXT = `{
  "version": 1,
  "clauses": [
    {
      "clause": "CD-27#test-body-logic",
      "sight": {
        "kind": "symptom-by-form",
        "forms": [
          { "form": "a-for-loop", "symptom": "loop-keyword" },
          { "form": "a-let", "symptom": "rebinding" }
        ]
      },
      "checks": ["loop-keyword#test-body", "rebinding#test-body"],
      "anchor": { "kind": "file" }
    },
    {
      "clause": "CD-15#loops",
      "sight": { "kind": "one-symptom", "symptom": "loop-keyword" },
      "checks": ["loop-keyword#loops"],
      "anchor": { "kind": "file" }
    },
    {
      "clause": "CD-13#layering",
      "sight": { "kind": "one-symptom", "symptom": "rebinding" },
      "checks": []
    },
    {
      "clause": "CD-19#import-boundaries",
      "sight": { "kind": "one-symptom", "symptom": "outside-import-past-a-boundary" },
      "checks": ["outside-import-past-a-boundary#import-or-require"],
      "anchor": { "kind": "file" }
    }
  ],
  "recordKinds": {}
}`;

const HONE_CATALOGUES: readonly RuleSetContent<Check>[] = [
  { ruleSet: TOOL_RULE_SET, catalogue: SETTINGS_CATALOGUE },
];

const createToolFolder = (request: {
  readonly catalogues: readonly RuleSetContent<Check>[];
  readonly repoRoot: AbsolutePath;
}) => ({
  fileText: {
    exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
    read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: HONE_NAMES_TEXT }),
  },
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
  installRoot: request.repoRoot,
  repoRoot: request.repoRoot,
  content: createRuleContent({ catalogues: request.catalogues }),
});

const createTeamRecordsSource = (request: {
  readonly team: ClauseAddress;
  readonly recordsFolder: RepoPath;
  readonly selectionFile: RepoPath;
  readonly repoRoot: AbsolutePath;
  readonly symptom: Pick<Symptom, "name" | "correctUses">;
  readonly check: Pick<Check, "name" | "findingSpecifics">;
  readonly entries: readonly StructuralExceptionEntry[];
  readonly selectionText: string;
  readonly followingNamesText: string;
}): FoundTreeRecordsSource => {
  const symptom: Symptom = {
    ...request.symptom,
    ruleSet: request.team.ruleSet,
    title: "Team symptom",
    seen: "A team's own breach.",
    mayIndicate: [],
    breachUsuallySits: "in the unit",
    recipes: [],
  };
  const check: Check = {
    ...request.check,
    page: `${symptom.name}/${request.check.name}.md`,
    engines: [WALKER],
    forms: [],
    symptom,
  };
  const folder = createToolFolder({
    catalogues: [
      {
        ruleSet: request.team.ruleSet,
        catalogue: { ...SETTINGS_CATALOGUE, symptoms: [symptom], checks: [check] },
      },
    ],
    repoRoot: request.repoRoot,
  });
  const read = vi
    .fn<FileTextPort["read"]>()
    .mockReturnValueOnce({ outcome: "ok", value: HONE_NAMES_TEXT })
    .mockReturnValueOnce({ outcome: "ok", value: request.followingNamesText });
  return createFoundTreeRecordsSource({
    recordsFolder: request.recordsFolder,
    selectionFile: request.selectionFile,
    source: createRecordsSource(NOTHING_HELD),
    exceptions: {
      readAt: vi
        .fn<FoundTreeExceptions["readAt"]>()
        .mockReturnValue({ outcome: "ok", value: request.entries }),
    },
    foundTree: {
      readText: vi.fn<FoundTreeTextPort["readText"]>().mockReturnValue({
        outcome: "ok",
        value: { presence: "present-in-tree", text: request.selectionText },
      }),
    },
    repoRoot: request.repoRoot,
    folder: { ...folder, fileText: { ...folder.fileText, read } },
  });
};

describe("createFoundTreeRecordsSource", () => {
  it("reads the records the working tree holds as they are", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");
    const file = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(file.outcome === "ok");
    const held: HeldRecords = {
      ...NOTHING_HELD,
      documents: [
        {
          file: file.value,
          entries: [
            { kind: "read", place: { file: file.value, index: 0 } },
            { kind: "read", place: { file: file.value, index: 1 } },
          ],
        },
      ],
    };
    const source = createFoundTreeRecordsSource({
      recordsFolder: recordsFolder.value,
      selectionFile: selectionFile.value,
      source: createRecordsSource(held),
      exceptions: createFoundTreeExceptions(),
      foundTree: {
        readText: vi
          .fn<FoundTreeTextPort["readText"]>()
          .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-tree" } }),
      },
      repoRoot: repoRoot.value,
      folder: createToolFolder({ catalogues: HONE_CATALOGUES, repoRoot: repoRoot.value }),
    });

    const read = source.read();

    expect(read).toEqual({ outcome: "ok", value: held });
  });

  it("holds at the base the records the version 1 entries at the found tree become, and asks the records folder for nothing at the base", () => {
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const selectionFile = createRepoPath("config/disciplines.json");
    assert(selectionFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const underlying = createRecordsSource(NOTHING_HELD);
    const exceptions = createFoundTreeExceptions();
    const foundTree: FoundTreeTextPort = {
      readText: vi
        .fn<FoundTreeTextPort["readText"]>()
        .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-tree" } }),
    };
    const source = createFoundTreeRecordsSource({
      recordsFolder: recordsFolder.value,
      selectionFile: selectionFile.value,
      source: underlying,
      exceptions,
      foundTree,
      repoRoot: repoRoot.value,
      folder: createToolFolder({ catalogues: HONE_CATALOGUES, repoRoot: repoRoot.value }),
    });

    const atBase = source.readAt();
    const askedRecords = vi.mocked(underlying.readAt).mock.calls;
    const askedEntries = vi.mocked(exceptions.readAt).mock.calls;
    const askedSelection = vi.mocked(foundTree.readText).mock.calls;

    expect({ atBase, askedRecords, askedEntries, askedSelection }).toEqual({
      atBase: { outcome: "ok", value: { documents: [AUTHORISED_DOCUMENT], unmapped: [] } },
      askedRecords: [],
      askedEntries: [[]],
      askedSelection: [[{ repoRoot: repoRoot.value, file: "config/disciplines.json" }]],
    });
  });

  it("fails at the base with the found tree's read failure", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");
    const source = createFoundTreeRecordsSource({
      recordsFolder: recordsFolder.value,
      selectionFile: selectionFile.value,
      source: createRecordsSource(NOTHING_HELD),
      exceptions: createFoundTreeExceptions(),
      foundTree: {
        readText: vi.fn<FoundTreeTextPort["readText"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "found-tree-file-unreadable",
            file: selectionFile.value,
            detail: "EACCES",
          },
        }),
      },
      repoRoot: repoRoot.value,
      folder: createToolFolder({ catalogues: HONE_CATALOGUES, repoRoot: repoRoot.value }),
    });

    const atBase = source.readAt();

    expect(atBase).toEqual({
      outcome: "failed",
      error: {
        kind: "found-tree-file-unreadable",
        file: selectionFile.value,
        detail: "EACCES",
      },
    });
  });

  it("holds at the base a team's authorised location at the check its catalogue names for its clause", () => {
    const team = createClauseAddress("acme/ACME-1#console-calls");
    assert(team.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const source = createTeamRecordsSource({
      team: team.value,
      recordsFolder: recordsFolder.value,
      selectionFile: selectionFile.value,
      repoRoot: repoRoot.value,
      symptom: { name: "direct-console", correctUses: [] },
      check: { name: "console-calls", findingSpecifics: [] },
      entries: [
        {
          kind: "authorised-location",
          clause: "acme/ACME-1#console-calls",
          file: "src/a.ts",
          reason: "the one place",
        },
      ],
      selectionText:
        '{ "version": 1, "ruleSets": { "acme": "." }, "clauses": { "acme/ACME-1#console-calls": "walker" } }',
      followingNamesText:
        '{ "version": 1, "clauses": [{ "clause": "acme/ACME-1#console-calls", "sight": { "kind": "one-symptom", "symptom": "direct-console" }, "checks": ["direct-console#console-calls"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
    });

    const atBase = source.readAt();

    expect(atBase).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/acme/authorised-locations/direct-console.json",
            document: {
              version: 2,
              records: [
                {
                  answers: "direct-console#console-calls",
                  file: "src/a.ts",
                  carried: {
                    kind: "authorised-location",
                    clause: "acme/ACME-1#console-calls",
                    file: "src/a.ts",
                    reason: "the one place",
                  },
                },
              ],
            },
          },
        ],
        unmapped: [],
      },
    });
  });

  it("holds at the base a team's carve-out at the check its catalogue names for its clause", () => {
    const team = createClauseAddress("acme/ACME-1#console-calls");
    assert(team.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const source = createTeamRecordsSource({
      team: team.value,
      recordsFolder: recordsFolder.value,
      selectionFile: selectionFile.value,
      repoRoot: repoRoot.value,
      symptom: { name: "direct-console", correctUses: [] },
      check: { name: "console-calls", findingSpecifics: [] },
      entries: [{ kind: "file-carve-out", clause: "acme/ACME-1#console-calls", file: "src/b.ts" }],
      selectionText:
        '{ "version": 1, "ruleSets": { "acme": "." }, "clauses": { "acme/ACME-1#console-calls": "walker" } }',
      followingNamesText:
        '{ "version": 1, "clauses": [{ "clause": "acme/ACME-1#console-calls", "sight": { "kind": "one-symptom", "symptom": "direct-console" }, "checks": ["direct-console#console-calls"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
    });

    const atBase = source.readAt();

    expect(atBase).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/acme/debt/direct-console.json",
            document: {
              version: 2,
              records: [
                {
                  answers: "direct-console#console-calls",
                  file: "src/b.ts",
                  carried: {
                    kind: "file-carve-out",
                    clause: "acme/ACME-1#console-calls",
                    file: "src/b.ts",
                  },
                },
              ],
            },
          },
        ],
        unmapped: [],
      },
    });
  });

  it("holds at the base a record for each package the found tree's disciplines.json confined", () => {
    const carried: StructuralExceptionEntry = {
      kind: "authorised-location",
      clause: "CD-19#import-boundaries",
      file: "src/ids.ts",
      reason: "wraps uuid",
    };
    const team = createClauseAddress("CD-19#import-boundaries");
    assert(team.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const source = createTeamRecordsSource({
      team: team.value,
      recordsFolder: recordsFolder.value,
      selectionFile: selectionFile.value,
      repoRoot: repoRoot.value,
      symptom: {
        name: "outside-import-past-a-boundary",
        correctUses: [
          { situation: "adapter", kind: AUTHORISED_LOCATION_KIND, binds: ["outside-party"] },
        ],
      },
      check: { name: "import-or-require", findingSpecifics: ["outside-party"] },
      entries: [carried],
      selectionText:
        '{ "version": 1, "ruleSets": {}, "clauses": { "CD-19#import-boundaries": "walker" }, "clauseSettings": { "CD-19#import-boundaries": { "confinedPackages": ["uuid"] } } }',
      followingNamesText: HONE_NAMES_TEXT,
    });

    const atBase = source.readAt();

    expect(atBase).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/authorised-locations/outside-import-past-a-boundary.json",
            document: {
              version: 2,
              records: [
                {
                  answers: "outside-import-past-a-boundary#import-or-require",
                  file: "src/ids.ts",
                  outsideParty: "uuid",
                  carried,
                },
                {
                  answers: "outside-import-past-a-boundary#import-or-require",
                  file: "src/ids.ts",
                  outsideParty: "node:",
                  carried,
                },
              ],
            },
          },
        ],
        unmapped: [],
      },
    });
  });
});

describe("createFoundTreeRecordsSourceFactory", () => {
  it("holds at the base the records the found tree's entries become, under the records folder it is handed", () => {
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const selectionFile = createRepoPath("config/disciplines.json");
    assert(selectionFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const createSourceFactory = createFoundTreeRecordsSourceFactory({
      recordsFolder: recordsFolder.value,
      selectionFile: selectionFile.value,
    });
    const foundTree: FoundTreeTextPort = {
      readText: vi
        .fn<FoundTreeTextPort["readText"]>()
        .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-tree" } }),
    };
    const recordsSourceOf = createSourceFactory({
      recordsSourceOf: () => createRecordsSource(NOTHING_HELD),
      exceptionsOf: createFoundTreeExceptions,
      foundTree,
    });
    const source = recordsSourceOf({
      ...createToolFolder({ catalogues: HONE_CATALOGUES, repoRoot: repoRoot.value }),
      directory: { list: vi.fn() },
      git: { textInBase: vi.fn() },
      gitTree: { pathsAt: vi.fn() },
      repoRoot: repoRoot.value,
    });

    const atBase = source.readAt();
    const askedSelection = vi.mocked(foundTree.readText).mock.calls;

    expect({ atBase, askedSelection }).toEqual({
      atBase: {
        outcome: "ok",
        value: {
          documents: [
            {
              ...AUTHORISED_DOCUMENT,
              file: "config/records/authorised-locations/loop-keyword.json",
            },
          ],
          unmapped: [],
        },
      },
      askedSelection: [[{ repoRoot: repoRoot.value, file: "config/disciplines.json" }]],
    });
  });
});
