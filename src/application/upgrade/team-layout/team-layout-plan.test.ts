import { assert, describe, expect, it, vi } from "vitest";

import { createCatalogueName } from "../../../domain/language-layer/catalogue-name.ts";
import type { CatalogueName } from "../../../domain/language-layer/catalogue-name.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import type { RuleSetName } from "../../../domain/rule-set/identifier-types.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type {
  ImportsRewrittenOf,
  CreateItemFileTexts,
  TeamDefinition,
  VersionOneTeamClause,
  VersionOneTeamLayout,
} from "../../ports/upgrade/version-one-team-layout.ts";
import { type TeamLayoutPlanRequest, teamLayoutPlanOf } from "./team-layout-plan.ts";

const mapTitleToItemFileTexts: CreateItemFileTexts = ({ title }) => [
  { extension: ".md", text: title },
  { extension: ".json", text: "{}\n" },
];

const ITEM_FILE_TEXTS = [
  { extension: ".md", text: "item text" },
  { extension: ".json", text: "{}\n" },
];

const importsRewritten = vi
  .fn<ImportsRewrittenOf>()
  .mockReturnValue({ outcome: "ok", value: "rewritten\n" });

const UNREAD_PLAN_INPUTS = {
  toolChecks: [],
  createItemFileTexts: () => ITEM_FILE_TEXTS,
  importsRewrittenOf: importsRewritten,
} satisfies Omit<TeamLayoutPlanRequest, "layouts">;

const LAYOUT_ADDRESSES = ["acme/ACME-1#console-calls", "acme/ACME-1#draft-calls"] as const;

const CATALOGUE_NAMES = ["direct-console", "console-calls", "draft-calls"] as const;

const LAYOUT_FILE_PATHS = [
  "acme/version-two-names.json",
  "acme/rules/ACME-1/discipline.json",
  "acme/mechanisms/eslint/ACME-1/piece.json",
] as const;

const LAYOUT_PATHS = ["acme", ...LAYOUT_FILE_PATHS, "src/a.ts"] as const;

const PIECE_PATHS = ["acme/mechanisms/eslint/ACME-1", "plugin.ts", "helpers/names.ts"] as const;

const SHARING_PIECE_PATHS = [...PIECE_PATHS, "plugin.test.ts", "draft.ts"] as const;

const createConsolePieces = (request: {
  readonly edition: Edition;
  readonly piecePaths: {
    readonly folder: RepoPath;
    readonly plugin: RepoPath;
    readonly names: RepoPath;
  };
}): VersionOneTeamClause["pieces"] => [
  {
    mechanism: "eslint",
    settings: { pluginNamespace: "acme", pluginModule: "plugin.ts", rule: "no-console" },
    checkSettings: {},
    editions: { declared: [request.edition], default: request.edition, latest: request.edition },
    folder: request.piecePaths.folder,
    module: request.piecePaths.plugin,
    files: [
      { file: request.piecePaths.plugin, text: "export default {};\n" },
      { file: request.piecePaths.names, text: "export const names = [];\n" },
    ],
  },
];

const createConsole = (request: {
  readonly edition: Edition;
  readonly clause: ClauseAddress;
  readonly caseFile: RepoPath;
  readonly piecePaths: {
    readonly folder: RepoPath;
    readonly plugin: RepoPath;
    readonly names: RepoPath;
  };
}) =>
  ({
    clause: request.clause,
    summary: "no direct console output",
    anchor: { kind: "keyword", keyword: "console" },
    exceptions: "allowed",
    cases: {
      flag: [
        {
          name: "log",
          fileName: request.caseFile,
          source: "console.log(1);\n",
          expectedLines: [1],
        },
      ],
      allow: [],
    },
    pieces: createConsolePieces({ edition: request.edition, piecePaths: request.piecePaths }),
  }) satisfies Omit<VersionOneTeamClause, "naming">;

const DRAFT = {
  summary: "no draft output",
  anchor: { kind: "file" },
  exceptions: "refused",
  cases: { flag: [], allow: [] },
  pieces: [],
} satisfies Omit<VersionOneTeamClause, "naming" | "clause">;

const PRINCIPLE_REF = { kind: "principle", name: "repository-ready" } as const;

const CASE_REF = { kind: "case", name: "changes-a-repository" } as const;

const PRINCIPLE: TeamDefinition = {
  kind: "principle",
  name: "repository-ready",
  title: "Repository ready",
  facts: {},
  refers: [],
};

const CASE: TeamDefinition = {
  kind: "case",
  name: "changes-a-repository",
  title: "Changes a repository",
  facts: { standing: "accepted", owes: [{ principle: "repository-ready" }] },
  refers: [PRINCIPLE_REF],
};

const SYMPTOM: TeamDefinition = {
  kind: "symptom",
  name: "direct-console",
  title: "Direct console",
  facts: { group: "Repository health" },
  refers: [CASE_REF, PRINCIPLE_REF],
};

const CONSOLE_NAMING = { naming: "named", title: "Console calls" } as const;

const DRAFT_NAMING = { naming: "named", title: "Draft calls" } as const;

const LAYOUT = {
  definitions: [PRINCIPLE, CASE, SYMPTOM],
} satisfies Omit<
  VersionOneTeamLayout,
  "clauses" | "ruleSet" | "location" | "namesFile" | "versionOneFiles"
>;

const MOVED = new Map([
  [
    "acme/mechanisms/eslint/ACME-1/plugin.ts",
    "acme/engines/eslint/direct-console/console-calls/plugin.ts",
  ],
  [
    "acme/mechanisms/eslint/ACME-1/plugin.test.ts",
    "acme/engines/eslint/direct-console/console-calls/plugin.test.ts",
  ],
  [
    "acme/mechanisms/eslint/ACME-1/draft.ts",
    "acme/engines/eslint/direct-console/draft-calls/draft.ts",
  ],
  [
    "acme/mechanisms/eslint/ACME-1/helpers/names.ts",
    "acme/engines/eslint/direct-console/console-calls/helpers/names.ts",
  ],
]);

const createLayoutFixtures = (request: {
  readonly edition: Edition;
  readonly acme: RuleSetName;
  readonly consoleClause: ClauseAddress;
  readonly draftClause: ClauseAddress;
  readonly paths: {
    readonly root: RepoPath;
    readonly namesFile: RepoPath;
    readonly disciplineFile: RepoPath;
    readonly pieceFile: RepoPath;
    readonly caseFile: RepoPath;
    readonly folder: RepoPath;
    readonly plugin: RepoPath;
    readonly names: RepoPath;
  };
}) => ({
  console: createConsole({
    edition: request.edition,
    clause: request.consoleClause,
    caseFile: request.paths.caseFile,
    piecePaths: request.paths,
  }),
  draft: { ...DRAFT, clause: request.draftClause },
  teamLayout: {
    ...LAYOUT,
    location: { location: "folder", path: request.paths.root },
    namesFile: request.paths.namesFile,
    versionOneFiles: [request.paths.disciplineFile, request.paths.pieceFile],
    ruleSet: { name: request.acme },
  } satisfies Omit<VersionOneTeamLayout, "clauses">,
});

const createNamedLayout = (request: {
  readonly console: Omit<VersionOneTeamClause, "naming">;
  readonly draft: Omit<VersionOneTeamClause, "naming">;
  readonly teamLayout: Omit<VersionOneTeamLayout, "clauses">;
  readonly directConsole: CatalogueName;
  readonly consoleCalls: CatalogueName;
  readonly draftCalls: CatalogueName;
}): VersionOneTeamLayout => ({
  ...request.teamLayout,
  clauses: [
    {
      ...request.console,
      naming: {
        ...CONSOLE_NAMING,
        check: {
          symptom: request.directConsole,
          check: request.consoleCalls,
        },
      },
    },
    {
      ...request.draft,
      naming: {
        ...DRAFT_NAMING,
        check: { symptom: request.directConsole, check: request.draftCalls },
      },
    },
  ],
});

const createSharingLayout = (request: {
  readonly edition: Edition;
  readonly acme: RuleSetName;
  readonly consoleClause: ClauseAddress;
  readonly draftClause: ClauseAddress;
  readonly checkNames: {
    readonly directConsole: CatalogueName;
    readonly consoleCalls: CatalogueName;
    readonly draftCalls: CatalogueName;
  };
  readonly layoutPaths: {
    readonly root: RepoPath;
    readonly namesFile: RepoPath;
    readonly disciplineFile: RepoPath;
    readonly pieceFile: RepoPath;
    readonly caseFile: RepoPath;
  };
  readonly piecePaths: {
    readonly folder: RepoPath;
    readonly plugin: RepoPath;
    readonly names: RepoPath;
    readonly pluginTest: RepoPath;
    readonly draftModule: RepoPath;
  };
}): VersionOneTeamLayout => {
  const fixtures = createLayoutFixtures({
    ...request,
    paths: { ...request.layoutPaths, ...request.piecePaths },
  });
  const [consolePiece] = fixtures.console.pieces;
  assert.isDefined(consolePiece);
  const sharedFiles = [
    { file: request.piecePaths.plugin, text: 'import { names } from "./helpers/names.ts";\n' },
    { file: request.piecePaths.pluginTest, text: 'import plugin from "./plugin.ts";\n' },
    { file: request.piecePaths.draftModule, text: 'import { names } from "./helpers/names.ts";\n' },
    { file: request.piecePaths.names, text: "export const names = [];\n" },
  ];
  return {
    ...fixtures.teamLayout,
    clauses: [
      {
        ...fixtures.draft,
        naming: {
          ...DRAFT_NAMING,
          check: {
            symptom: request.checkNames.directConsole,
            check: request.checkNames.draftCalls,
          },
        },
        pieces: [
          {
            mechanism: "eslint",
            settings: { pluginNamespace: "acme", pluginModule: "draft.ts", rule: "no-draft" },
            checkSettings: {},
            editions: {
              declared: [request.edition],
              default: request.edition,
              latest: request.edition,
            },
            folder: request.piecePaths.folder,
            module: request.piecePaths.draftModule,
            files: sharedFiles,
          },
        ],
      },
      {
        ...fixtures.console,
        naming: {
          ...CONSOLE_NAMING,
          check: {
            symptom: request.checkNames.directConsole,
            check: request.checkNames.consoleCalls,
          },
        },
        pieces: [{ ...consolePiece, files: sharedFiles }],
      },
    ],
  };
};

describe("teamLayoutPlanOf", () => {
  it("writes the team's definitions, a page per check, the clauses' version 1 names, and each piece's folder through the import rewriter with its examples", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const addresses = everyOk({ entries: LAYOUT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [consoleClause, draftClause] = addresses.value;
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const layoutResult = everyOk({ entries: LAYOUT_PATHS, resolve: createRepoPath });
    assert(layoutResult.outcome === "ok");
    const [root, namesFile, disciplineFile, pieceFile, caseFile] = layoutResult.value;
    const pieceResult = everyOk({ entries: PIECE_PATHS, resolve: createRepoPath });
    assert(pieceResult.outcome === "ok");
    const [folder, plugin, names] = pieceResult.value;
    const fixtures = createLayoutFixtures({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause,
      draftClause,
      paths: { root, namesFile, disciplineFile, pieceFile, caseFile, folder, plugin, names },
    });
    const catalogues = everyOk({ entries: CATALOGUE_NAMES, resolve: createCatalogueName });
    assert(catalogues.outcome === "ok");
    const [directConsole, consoleCalls, draftCalls] = catalogues.value;

    const plan = teamLayoutPlanOf({
      layouts: [createNamedLayout({ ...fixtures, directConsole, consoleCalls, draftCalls })],
      toolChecks: [],
      createItemFileTexts: mapTitleToItemFileTexts,
      importsRewrittenOf: importsRewritten,
    });

    expect(plan).toMatchObject({
      outcome: "ok",
      value: {
        files: [
          { file: "acme/rules/principles/repository-ready.md", text: "Repository ready" },
          { file: "acme/rules/principles/repository-ready.json", text: "{}\n" },
          { file: "acme/rules/cases/changes-a-repository.md", text: "Changes a repository" },
          { file: "acme/rules/cases/changes-a-repository.json", text: "{}\n" },
          { file: "acme/rules/typescript/symptoms/direct-console.md", text: "Direct console" },
          { file: "acme/rules/typescript/symptoms/direct-console.json", text: "{}\n" },
          {
            file: "acme/rules/typescript/symptoms/direct-console/console-calls.md",
            text: "Console calls",
          },
          {
            file: "acme/rules/typescript/symptoms/direct-console/console-calls.json",
            text: "{}\n",
          },
          {
            file: "acme/rules/typescript/symptoms/direct-console/draft-calls.md",
            text: "Draft calls",
          },
          { file: "acme/rules/typescript/symptoms/direct-console/draft-calls.json", text: "{}\n" },
          {
            file: "acme/rules/version-one-names.json",
            text: '{\n  "version": 1,\n  "clauses": [\n    {\n      "clause": "acme/ACME-1#console-calls",\n      "sight": {\n        "kind": "one-symptom",\n        "symptom": "direct-console"\n      },\n      "checks": [\n        "direct-console#console-calls"\n      ],\n      "anchor": {\n        "kind": "keyword",\n        "keyword": "console"\n      }\n    },\n    {\n      "clause": "acme/ACME-1#draft-calls",\n      "sight": {\n        "kind": "one-symptom",\n        "symptom": "direct-console"\n      },\n      "checks": [\n        "direct-console#draft-calls"\n      ],\n      "anchor": {\n        "kind": "file"\n      }\n    }\n  ],\n  "recordKinds": {}\n}\n',
          },
          {
            file: "acme/engines/eslint/direct-console/console-calls/piece.json",
            text: '{\n  "version": 2,\n  "exceptions": "allowed",\n  "checkSettings": {},\n  "anchor": {\n    "kind": "keyword",\n    "keyword": "console"\n  },\n  "settings": {\n    "pluginNamespace": "acme",\n    "pluginModule": "plugin.ts",\n    "rule": "no-console"\n  },\n  "editions": [\n    "1"\n  ]\n}\n',
          },
          {
            file: "acme/engines/eslint/direct-console/console-calls/console-calls.examples.json",
            text: '{\n  "flag": [\n    {\n      "name": "log",\n      "fileName": "src/a.ts",\n      "source": "console.log(1);\\n",\n      "expectedLines": [\n        1\n      ]\n    }\n  ],\n  "allow": []\n}\n',
          },
          {
            file: "acme/engines/eslint/direct-console/console-calls/plugin.ts",
            text: "rewritten\n",
          },
          {
            file: "acme/engines/eslint/direct-console/console-calls/helpers/names.ts",
            text: "rewritten\n",
          },
        ],
      },
    });
  });

  it("removes the version 1 files and the folders they leave, deepest first", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const addresses = everyOk({ entries: LAYOUT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [consoleClause, draftClause] = addresses.value;
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const layoutResult = everyOk({ entries: LAYOUT_PATHS, resolve: createRepoPath });
    assert(layoutResult.outcome === "ok");
    const [root, namesFile, disciplineFile, pieceFile, caseFile] = layoutResult.value;
    const pieceResult = everyOk({ entries: PIECE_PATHS, resolve: createRepoPath });
    assert(pieceResult.outcome === "ok");
    const [folder, plugin, names] = pieceResult.value;
    const fixtures = createLayoutFixtures({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause,
      draftClause,
      paths: { root, namesFile, disciplineFile, pieceFile, caseFile, folder, plugin, names },
    });
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);
    const catalogues = everyOk({ entries: CATALOGUE_NAMES, resolve: createCatalogueName });
    assert(catalogues.outcome === "ok");
    const [directConsole, consoleCalls, draftCalls] = catalogues.value;
    const layout = createNamedLayout({ ...fixtures, directConsole, consoleCalls, draftCalls });

    const plan = teamLayoutPlanOf({
      layouts: [layout],
      toolChecks: [],
      createItemFileTexts,
      importsRewrittenOf: importsRewritten,
    });

    expect(plan).toMatchObject({
      outcome: "ok",
      value: {
        removed: [
          "acme/rules/ACME-1/discipline.json",
          "acme/mechanisms/eslint/ACME-1/piece.json",
          "acme/mechanisms/eslint/ACME-1/plugin.ts",
          "acme/mechanisms/eslint/ACME-1/helpers/names.ts",
          "acme/version-two-names.json",
        ],
        folders: [
          "acme/mechanisms/eslint/ACME-1/helpers",
          "acme/mechanisms/eslint/ACME-1",
          "acme/rules/ACME-1",
          "acme/mechanisms/eslint",
          "acme/rules",
          "acme/mechanisms",
        ],
      },
    });
  });

  it("places the layout of a rule set kept at the repository root at the root", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const files = everyOk({ entries: LAYOUT_FILE_PATHS, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [namesFile, disciplineFile, pieceFile] = files.value;
    const teamLayout = {
      ...LAYOUT,
      ruleSet: { name: acme.value },
      namesFile,
      versionOneFiles: [disciplineFile, pieceFile],
    };

    const plan = teamLayoutPlanOf({
      layouts: [{ ...teamLayout, location: { location: "repo-root" }, clauses: [] }],
      toolChecks: [],
      createItemFileTexts: mapTitleToItemFileTexts,
      importsRewrittenOf: importsRewritten,
    });

    expect(plan).toMatchObject({
      outcome: "ok",
      value: {
        files: [
          { file: "rules/principles/repository-ready.md", text: "Repository ready" },
          { file: "rules/principles/repository-ready.json", text: "{}\n" },
          { file: "rules/cases/changes-a-repository.md" },
          { file: "rules/cases/changes-a-repository.json" },
          { file: "rules/typescript/symptoms/direct-console.md" },
          { file: "rules/typescript/symptoms/direct-console.json" },
          {
            file: "rules/version-one-names.json",
            text: '{\n  "version": 1,\n  "clauses": [],\n  "recordKinds": {}\n}\n',
          },
        ],
      },
    });
  });

  it("refuses every unnamed clause and every definition the named clauses need but the names file lacks, of every rule set, together", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const addresses = everyOk({ entries: LAYOUT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [consoleClause, draftClause] = addresses.value;
    const ruleSets = everyOk({ entries: ["acme", "docs"] as const, resolve: createRuleSetName });
    assert(ruleSets.outcome === "ok");
    const [acme, docs] = ruleSets.value;
    const layoutResult = everyOk({ entries: LAYOUT_PATHS, resolve: createRepoPath });
    assert(layoutResult.outcome === "ok");
    const [root, namesFile, disciplineFile, pieceFile, caseFile] = layoutResult.value;
    const pieceResult = everyOk({
      entries: [...PIECE_PATHS, "docs/version-two-names.json"] as const,
      resolve: createRepoPath,
    });
    assert(pieceResult.outcome === "ok");
    const [folder, plugin, names, docsNames] = pieceResult.value;
    const catalogues = everyOk({ entries: CATALOGUE_NAMES, resolve: createCatalogueName });
    assert(catalogues.outcome === "ok");
    const [directConsole, , draftCalls] = catalogues.value;
    const { console, draft, teamLayout } = createLayoutFixtures({
      edition: firstEdition.value,
      acme,
      consoleClause,
      draftClause,
      paths: { root, namesFile, disciplineFile, pieceFile, caseFile, folder, plugin, names },
    });
    const check = { symptom: directConsole, check: draftCalls };
    const namedDraft: VersionOneTeamClause = { ...draft, naming: { ...DRAFT_NAMING, check } };

    const plan = teamLayoutPlanOf({
      layouts: [
        {
          ...teamLayout,
          clauses: [{ ...console, naming: { naming: "unnamed" } }, namedDraft],
          definitions: [SYMPTOM],
        },
        {
          ...teamLayout,
          ruleSet: { name: docs },
          namesFile: docsNames,
          clauses: [{ ...draft, naming: { naming: "unnamed" } }],
          definitions: [],
        },
      ],
      ...UNREAD_PLAN_INPUTS,
    });

    expect(plan).toEqual({
      outcome: "failed",
      error: {
        kind: "team-names-missing",
        missing: [
          { missing: "clause", clause: consoleClause, namesFile: "acme/version-two-names.json" },
          { missing: "definition", definition: CASE_REF, namesFile: "acme/version-two-names.json" },
          {
            missing: "definition",
            definition: PRINCIPLE_REF,
            namesFile: "acme/version-two-names.json",
          },
          { missing: "clause", clause: draftClause, namesFile: "docs/version-two-names.json" },
        ],
      },
    });
  });

  it("refuses a symptom a named clause sees that the names file does not define", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const addresses = everyOk({ entries: LAYOUT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [consoleClause, draftClause] = addresses.value;
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const layoutResult = everyOk({ entries: LAYOUT_PATHS, resolve: createRepoPath });
    assert(layoutResult.outcome === "ok");
    const [root, namesFile, disciplineFile, pieceFile, caseFile] = layoutResult.value;
    const pieceResult = everyOk({ entries: PIECE_PATHS, resolve: createRepoPath });
    assert(pieceResult.outcome === "ok");
    const [folder, plugin, names] = pieceResult.value;
    const fixtures = createLayoutFixtures({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause,
      draftClause,
      paths: { root, namesFile, disciplineFile, pieceFile, caseFile, folder, plugin, names },
    });
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);
    const catalogues = everyOk({ entries: CATALOGUE_NAMES, resolve: createCatalogueName });
    assert(catalogues.outcome === "ok");
    const [directConsole, consoleCalls, draftCalls] = catalogues.value;
    const layout = createNamedLayout({ ...fixtures, directConsole, consoleCalls, draftCalls });

    const plan = teamLayoutPlanOf({
      layouts: [{ ...layout, definitions: [PRINCIPLE, CASE] }],
      toolChecks: [],
      createItemFileTexts,
      importsRewrittenOf: importsRewritten,
    });

    expect(plan).toEqual({
      outcome: "failed",
      error: {
        kind: "team-names-missing",
        missing: [
          {
            missing: "definition",
            definition: { kind: "symptom", name: "direct-console" },
            namesFile: "acme/version-two-names.json",
          },
        ],
      },
    });
  });

  it("moves each clause's module and its test to the clause's own check, the rest of a shared piece folder once to the first clause by name", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const addresses = everyOk({ entries: LAYOUT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [consoleClause, draftClause] = addresses.value;
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const layoutResult = everyOk({ entries: LAYOUT_PATHS, resolve: createRepoPath });
    assert(layoutResult.outcome === "ok");
    const [root, namesFile, disciplineFile, pieceFile, caseFile] = layoutResult.value;
    const pieceResult = everyOk({ entries: SHARING_PIECE_PATHS, resolve: createRepoPath });
    assert(pieceResult.outcome === "ok");
    const [folder, plugin, names, pluginTest, draftModule] = pieceResult.value;
    const catalogues = everyOk({ entries: CATALOGUE_NAMES, resolve: createCatalogueName });
    assert(catalogues.outcome === "ok");
    const [directConsole, consoleCalls, draftCalls] = catalogues.value;
    const sharingLayout = createSharingLayout({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause,
      draftClause,
      checkNames: { directConsole, consoleCalls, draftCalls },
      layoutPaths: { root, namesFile, disciplineFile, pieceFile, caseFile },
      piecePaths: { folder, plugin, names, pluginTest, draftModule },
    });

    const plan = teamLayoutPlanOf({
      layouts: [sharingLayout],
      ...UNREAD_PLAN_INPUTS,
    });

    expect(plan).toMatchObject({
      outcome: "ok",
      value: {
        files: expect.arrayContaining([
          {
            file: "acme/engines/eslint/direct-console/console-calls/plugin.ts",
            text: "rewritten\n",
          },
          {
            file: "acme/engines/eslint/direct-console/console-calls/plugin.test.ts",
            text: "rewritten\n",
          },
          { file: "acme/engines/eslint/direct-console/draft-calls/draft.ts", text: "rewritten\n" },
          {
            file: "acme/engines/eslint/direct-console/console-calls/helpers/names.ts",
            text: "rewritten\n",
          },
        ]),
      },
    });
  });

  it("rewrites the imports of the files a shared piece folder moves, naming each file by where it was and where it goes", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const addresses = everyOk({ entries: LAYOUT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [consoleClause, draftClause] = addresses.value;
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const layoutResult = everyOk({ entries: LAYOUT_PATHS, resolve: createRepoPath });
    assert(layoutResult.outcome === "ok");
    const [root, namesFile, disciplineFile, pieceFile, caseFile] = layoutResult.value;
    const pieceResult = everyOk({ entries: SHARING_PIECE_PATHS, resolve: createRepoPath });
    assert(pieceResult.outcome === "ok");
    const [folder, plugin, names, pluginTest, draftModule] = pieceResult.value;
    const catalogues = everyOk({ entries: CATALOGUE_NAMES, resolve: createCatalogueName });
    assert(catalogues.outcome === "ok");
    const [directConsole, consoleCalls, draftCalls] = catalogues.value;
    const sharingLayout = createSharingLayout({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause,
      draftClause,
      checkNames: { directConsole, consoleCalls, draftCalls },
      layoutPaths: { root, namesFile, disciplineFile, pieceFile, caseFile },
      piecePaths: { folder, plugin, names, pluginTest, draftModule },
    });
    const importsRewrittenOf = vi
      .fn<ImportsRewrittenOf>()
      .mockReturnValue({ outcome: "ok", value: "rewritten\n" });

    teamLayoutPlanOf({
      layouts: [sharingLayout],
      toolChecks: [],
      createItemFileTexts: () => ITEM_FILE_TEXTS,
      importsRewrittenOf,
    });

    expect(importsRewrittenOf).toHaveBeenCalledWith({
      text: 'import { names } from "./helpers/names.ts";\n',
      file: "acme/mechanisms/eslint/ACME-1/draft.ts",
      movedTo: "acme/engines/eslint/direct-console/draft-calls/draft.ts",
      folder: "acme/mechanisms/eslint/ACME-1",
      moved: MOVED,
    });
  });

  it("refuses a shared piece folder whose imports the rewriter cannot follow, naming the folder, the file and the line", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const addresses = everyOk({ entries: LAYOUT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [consoleClause, draftClause] = addresses.value;
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const layoutResult = everyOk({ entries: LAYOUT_PATHS, resolve: createRepoPath });
    assert(layoutResult.outcome === "ok");
    const [root, namesFile, disciplineFile, pieceFile, caseFile] = layoutResult.value;
    const pieceResult = everyOk({ entries: SHARING_PIECE_PATHS, resolve: createRepoPath });
    assert(pieceResult.outcome === "ok");
    const [folder, plugin, names, pluginTest, draftModule] = pieceResult.value;
    const catalogues = everyOk({ entries: CATALOGUE_NAMES, resolve: createCatalogueName });
    assert(catalogues.outcome === "ok");
    const [directConsole, consoleCalls, draftCalls] = catalogues.value;
    const sharingLayout = createSharingLayout({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause,
      draftClause,
      checkNames: { directConsole, consoleCalls, draftCalls },
      layoutPaths: { root, namesFile, disciplineFile, pieceFile, caseFile },
      piecePaths: { folder, plugin, names, pluginTest, draftModule },
    });

    const plan = teamLayoutPlanOf({
      layouts: [sharingLayout],
      toolChecks: [],
      createItemFileTexts: () => ITEM_FILE_TEXTS,
      importsRewrittenOf: vi
        .fn<ImportsRewrittenOf>()
        .mockReturnValue({ outcome: "failed", error: { reason: "target-not-moved", line: 2 } }),
    });

    expect(plan).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-folder-unsplittable",
        folder: "acme/mechanisms/eslint/ACME-1",
        split: {
          fault: "target-not-moved",
          file: "acme/mechanisms/eslint/ACME-1/plugin.ts",
          line: 2,
        },
      },
    });
  });

  it("refuses a team check named with an address Hone's catalogue already holds", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const addresses = everyOk({ entries: LAYOUT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [consoleClause, draftClause] = addresses.value;
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const layoutResult = everyOk({ entries: LAYOUT_PATHS, resolve: createRepoPath });
    assert(layoutResult.outcome === "ok");
    const [root, namesFile, disciplineFile, pieceFile, caseFile] = layoutResult.value;
    const pieceResult = everyOk({ entries: PIECE_PATHS, resolve: createRepoPath });
    assert(pieceResult.outcome === "ok");
    const [folder, plugin, names] = pieceResult.value;
    const fixtures = createLayoutFixtures({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause,
      draftClause,
      paths: { root, namesFile, disciplineFile, pieceFile, caseFile, folder, plugin, names },
    });
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);
    const catalogues = everyOk({ entries: CATALOGUE_NAMES, resolve: createCatalogueName });
    assert(catalogues.outcome === "ok");
    const [directConsole, consoleCalls, draftCalls] = catalogues.value;
    const layout = createNamedLayout({ ...fixtures, directConsole, consoleCalls, draftCalls });

    const plan = teamLayoutPlanOf({
      layouts: [layout],
      toolChecks: ["direct-console#console-calls"],
      createItemFileTexts,
      importsRewrittenOf: importsRewritten,
    });

    expect(plan).toEqual({
      outcome: "failed",
      error: {
        kind: "team-names-missing",
        missing: [
          {
            missing: "own-check-name",
            clause: fixtures.console.clause,
            check: { symptom: "direct-console", check: "console-calls" },
            namesFile: "acme/version-two-names.json",
          },
        ],
      },
    });
  });

  it("hands each definition and check its title and facts, the symptom seeing its clauses' summaries", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const addresses = everyOk({ entries: LAYOUT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [consoleClause, draftClause] = addresses.value;
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const layoutResult = everyOk({ entries: LAYOUT_PATHS, resolve: createRepoPath });
    assert(layoutResult.outcome === "ok");
    const [root, namesFile, disciplineFile, pieceFile, caseFile] = layoutResult.value;
    const pieceResult = everyOk({ entries: PIECE_PATHS, resolve: createRepoPath });
    assert(pieceResult.outcome === "ok");
    const [folder, plugin, names] = pieceResult.value;
    const fixtures = createLayoutFixtures({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause,
      draftClause,
      paths: { root, namesFile, disciplineFile, pieceFile, caseFile, folder, plugin, names },
    });
    const catalogues = everyOk({ entries: CATALOGUE_NAMES, resolve: createCatalogueName });
    assert(catalogues.outcome === "ok");
    const [directConsole, consoleCalls, draftCalls] = catalogues.value;
    const layout = createNamedLayout({ ...fixtures, directConsole, consoleCalls, draftCalls });
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);

    teamLayoutPlanOf({
      layouts: [layout],
      toolChecks: [],
      createItemFileTexts,
      importsRewrittenOf: importsRewritten,
    });

    expect(createItemFileTexts.mock.calls).toEqual([
      [{ title: "Repository ready", facts: {} }],
      [
        {
          title: "Changes a repository",
          facts: { standing: "accepted", owes: [{ principle: "repository-ready" }] },
        },
      ],
      [
        {
          title: "Direct console",
          facts: {
            group: "Repository health",
            seen: "no direct console output; no draft output",
          },
        },
      ],
      [{ title: "Console calls", facts: {} }],
      [{ title: "Draft calls", facts: {} }],
    ]);
  });

  it("writes nothing and removes nothing when no rule set needs converting", () => {
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);

    const plan = teamLayoutPlanOf({
      layouts: [],
      toolChecks: [],
      createItemFileTexts,
      importsRewrittenOf: importsRewritten,
    });

    expect(plan).toEqual({
      outcome: "ok",
      value: { files: [], removed: [], folders: [] },
    });
  });
});
