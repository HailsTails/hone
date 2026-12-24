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

const LAYOUT_FILE_PATHS = [
  "acme/version-two-names.json",
  "acme/rules/ACME-1/discipline.json",
  "acme/mechanisms/eslint/ACME-1/piece.json",
] as const;

const PIECE_PATHS = ["acme/mechanisms/eslint/ACME-1", "plugin.ts", "helpers/names.ts"] as const;

const CONSOLE_PLUGIN = "acme/engines/eslint/direct-console/console-calls/plugin.ts";
const CONSOLE_PLUGIN_TEST = "acme/engines/eslint/direct-console/console-calls/plugin.test.ts";
const DRAFT_PLUGIN = "acme/engines/eslint/direct-console/draft-calls/draft.ts";
const SHARED_NAMES = "acme/engines/eslint/direct-console/console-calls/helpers/names.ts";

const createConsolePieces = (request: {
  readonly edition: Edition;
  readonly piecePaths: {
    readonly folder: RepoPath;
    readonly plugin: RepoPath;
    readonly names: RepoPath;
  };
}): readonly [VersionOneTeamClause["pieces"][number]] => [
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
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const draftClause = createClauseAddress("acme/ACME-1#draft-calls");
    assert(draftClause.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const root = createRepoPath("acme");
    assert(root.outcome === "ok");
    const namesFile = createRepoPath("acme/version-two-names.json");
    assert(namesFile.outcome === "ok");
    const disciplineFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(disciplineFile.outcome === "ok");
    const pieceFile = createRepoPath("acme/mechanisms/eslint/ACME-1/piece.json");
    assert(pieceFile.outcome === "ok");
    const caseFile = createRepoPath("src/a.ts");
    assert(caseFile.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/eslint/ACME-1");
    assert(folder.outcome === "ok");
    const plugin = createRepoPath("plugin.ts");
    assert(plugin.outcome === "ok");
    const names = createRepoPath("helpers/names.ts");
    assert(names.outcome === "ok");
    const fixtures = createLayoutFixtures({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause: consoleClause.value,
      draftClause: draftClause.value,
      paths: {
        root: root.value,
        namesFile: namesFile.value,
        disciplineFile: disciplineFile.value,
        pieceFile: pieceFile.value,
        caseFile: caseFile.value,
        folder: folder.value,
        plugin: plugin.value,
        names: names.value,
      },
    });
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");

    const plan = teamLayoutPlanOf({
      layouts: [
        createNamedLayout({
          ...fixtures,
          directConsole: directConsole.value,
          consoleCalls: consoleCalls.value,
          draftCalls: draftCalls.value,
        }),
      ],
      toolChecks: [],
      createItemFileTexts: mapTitleToItemFileTexts,
      importsRewrittenOf: importsRewritten,
    });

    assert(plan.outcome === "ok");

    expect(plan.value.files).toEqual([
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
    ]);
  });

  it("removes the version 1 files and the folders they leave, deepest first", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const draftClause = createClauseAddress("acme/ACME-1#draft-calls");
    assert(draftClause.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const root = createRepoPath("acme");
    assert(root.outcome === "ok");
    const namesFile = createRepoPath("acme/version-two-names.json");
    assert(namesFile.outcome === "ok");
    const disciplineFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(disciplineFile.outcome === "ok");
    const pieceFile = createRepoPath("acme/mechanisms/eslint/ACME-1/piece.json");
    assert(pieceFile.outcome === "ok");
    const caseFile = createRepoPath("src/a.ts");
    assert(caseFile.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/eslint/ACME-1");
    assert(folder.outcome === "ok");
    const plugin = createRepoPath("plugin.ts");
    assert(plugin.outcome === "ok");
    const names = createRepoPath("helpers/names.ts");
    assert(names.outcome === "ok");
    const fixtures = createLayoutFixtures({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause: consoleClause.value,
      draftClause: draftClause.value,
      paths: {
        root: root.value,
        namesFile: namesFile.value,
        disciplineFile: disciplineFile.value,
        pieceFile: pieceFile.value,
        caseFile: caseFile.value,
        folder: folder.value,
        plugin: plugin.value,
        names: names.value,
      },
    });
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const layout = createNamedLayout({
      ...fixtures,
      directConsole: directConsole.value,
      consoleCalls: consoleCalls.value,
      draftCalls: draftCalls.value,
    });

    const plan = teamLayoutPlanOf({
      layouts: [layout],
      toolChecks: [],
      createItemFileTexts,
      importsRewrittenOf: importsRewritten,
    });

    assert(plan.outcome === "ok");

    expect(plan.value.removed).toEqual([
      "acme/rules/ACME-1/discipline.json",
      "acme/mechanisms/eslint/ACME-1/piece.json",
      "acme/mechanisms/eslint/ACME-1/plugin.ts",
      "acme/mechanisms/eslint/ACME-1/helpers/names.ts",
      "acme/version-two-names.json",
    ]);
    expect(plan.value.folders).toEqual([
      "acme/mechanisms/eslint/ACME-1/helpers",
      "acme/mechanisms/eslint/ACME-1",
      "acme/rules/ACME-1",
      "acme/mechanisms/eslint",
      "acme/rules",
      "acme/mechanisms",
    ]);
  });

  it("places the layout of a rule set kept at the repository root at the root", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const namesFile = createRepoPath("acme/version-two-names.json");
    assert(namesFile.outcome === "ok");
    const disciplineFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(disciplineFile.outcome === "ok");
    const pieceFile = createRepoPath("acme/mechanisms/eslint/ACME-1/piece.json");
    assert(pieceFile.outcome === "ok");
    const teamLayout = {
      ...LAYOUT,
      ruleSet: { name: acme.value },
      namesFile: namesFile.value,
      versionOneFiles: [disciplineFile.value, pieceFile.value],
    };

    const plan = teamLayoutPlanOf({
      layouts: [{ ...teamLayout, location: { location: "repo-root" }, clauses: [] }],
      toolChecks: [],
      createItemFileTexts: mapTitleToItemFileTexts,
      importsRewrittenOf: importsRewritten,
    });

    assert(plan.outcome === "ok");

    expect(plan.value.files).toEqual([
      { file: "rules/principles/repository-ready.md", text: "Repository ready" },
      { file: "rules/principles/repository-ready.json", text: "{}\n" },
      { file: "rules/cases/changes-a-repository.md", text: "Changes a repository" },
      { file: "rules/cases/changes-a-repository.json", text: "{}\n" },
      { file: "rules/typescript/symptoms/direct-console.md", text: "Direct console" },
      { file: "rules/typescript/symptoms/direct-console.json", text: "{}\n" },
      {
        file: "rules/version-one-names.json",
        text: '{\n  "version": 1,\n  "clauses": [],\n  "recordKinds": {}\n}\n',
      },
    ]);
  });

  it("refuses every unnamed clause and every definition the named clauses need but the names file lacks, of every rule set, together", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const draftClause = createClauseAddress("acme/ACME-1#draft-calls");
    assert(draftClause.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const docs = createRuleSetName("docs");
    assert(docs.outcome === "ok");
    const root = createRepoPath("acme");
    assert(root.outcome === "ok");
    const namesFile = createRepoPath("acme/version-two-names.json");
    assert(namesFile.outcome === "ok");
    const disciplineFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(disciplineFile.outcome === "ok");
    const pieceFile = createRepoPath("acme/mechanisms/eslint/ACME-1/piece.json");
    assert(pieceFile.outcome === "ok");
    const caseFile = createRepoPath("src/a.ts");
    assert(caseFile.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/eslint/ACME-1");
    assert(folder.outcome === "ok");
    const plugin = createRepoPath("plugin.ts");
    assert(plugin.outcome === "ok");
    const names = createRepoPath("helpers/names.ts");
    assert(names.outcome === "ok");
    const docsNames = createRepoPath("docs/version-two-names.json");
    assert(docsNames.outcome === "ok");
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const { console, draft, teamLayout } = createLayoutFixtures({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause: consoleClause.value,
      draftClause: draftClause.value,
      paths: {
        root: root.value,
        namesFile: namesFile.value,
        disciplineFile: disciplineFile.value,
        pieceFile: pieceFile.value,
        caseFile: caseFile.value,
        folder: folder.value,
        plugin: plugin.value,
        names: names.value,
      },
    });
    const check = { symptom: directConsole.value, check: draftCalls.value };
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
          ruleSet: { name: docs.value },
          namesFile: docsNames.value,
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
          {
            missing: "clause",
            clause: consoleClause.value,
            namesFile: "acme/version-two-names.json",
          },
          { missing: "definition", definition: CASE_REF, namesFile: "acme/version-two-names.json" },
          {
            missing: "definition",
            definition: PRINCIPLE_REF,
            namesFile: "acme/version-two-names.json",
          },
          {
            missing: "clause",
            clause: draftClause.value,
            namesFile: "docs/version-two-names.json",
          },
        ],
      },
    });
  });

  it("refuses a symptom a named clause sees that the names file does not define", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const draftClause = createClauseAddress("acme/ACME-1#draft-calls");
    assert(draftClause.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const root = createRepoPath("acme");
    assert(root.outcome === "ok");
    const namesFile = createRepoPath("acme/version-two-names.json");
    assert(namesFile.outcome === "ok");
    const disciplineFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(disciplineFile.outcome === "ok");
    const pieceFile = createRepoPath("acme/mechanisms/eslint/ACME-1/piece.json");
    assert(pieceFile.outcome === "ok");
    const caseFile = createRepoPath("src/a.ts");
    assert(caseFile.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/eslint/ACME-1");
    assert(folder.outcome === "ok");
    const plugin = createRepoPath("plugin.ts");
    assert(plugin.outcome === "ok");
    const names = createRepoPath("helpers/names.ts");
    assert(names.outcome === "ok");
    const fixtures = createLayoutFixtures({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause: consoleClause.value,
      draftClause: draftClause.value,
      paths: {
        root: root.value,
        namesFile: namesFile.value,
        disciplineFile: disciplineFile.value,
        pieceFile: pieceFile.value,
        caseFile: caseFile.value,
        folder: folder.value,
        plugin: plugin.value,
        names: names.value,
      },
    });
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const layout = createNamedLayout({
      ...fixtures,
      directConsole: directConsole.value,
      consoleCalls: consoleCalls.value,
      draftCalls: draftCalls.value,
    });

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
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const draftClause = createClauseAddress("acme/ACME-1#draft-calls");
    assert(draftClause.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const root = createRepoPath("acme");
    assert(root.outcome === "ok");
    const namesFile = createRepoPath("acme/version-two-names.json");
    assert(namesFile.outcome === "ok");
    const disciplineFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(disciplineFile.outcome === "ok");
    const pieceFile = createRepoPath("acme/mechanisms/eslint/ACME-1/piece.json");
    assert(pieceFile.outcome === "ok");
    const caseFile = createRepoPath("src/a.ts");
    assert(caseFile.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/eslint/ACME-1");
    assert(folder.outcome === "ok");
    const plugin = createRepoPath("plugin.ts");
    assert(plugin.outcome === "ok");
    const names = createRepoPath("helpers/names.ts");
    assert(names.outcome === "ok");
    const pluginTest = createRepoPath("plugin.test.ts");
    assert(pluginTest.outcome === "ok");
    const draftModule = createRepoPath("draft.ts");
    assert(draftModule.outcome === "ok");
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const sharingLayout = createSharingLayout({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause: consoleClause.value,
      draftClause: draftClause.value,
      checkNames: {
        directConsole: directConsole.value,
        consoleCalls: consoleCalls.value,
        draftCalls: draftCalls.value,
      },
      layoutPaths: {
        root: root.value,
        namesFile: namesFile.value,
        disciplineFile: disciplineFile.value,
        pieceFile: pieceFile.value,
        caseFile: caseFile.value,
      },
      piecePaths: {
        folder: folder.value,
        plugin: plugin.value,
        names: names.value,
        pluginTest: pluginTest.value,
        draftModule: draftModule.value,
      },
    });

    const plan = teamLayoutPlanOf({
      layouts: [sharingLayout],
      ...UNREAD_PLAN_INPUTS,
    });

    assert(plan.outcome === "ok");

    expect(plan.value.files).toEqual(
      expect.arrayContaining([
        {
          file: CONSOLE_PLUGIN,
          text: "rewritten\n",
        },
        {
          file: CONSOLE_PLUGIN_TEST,
          text: "rewritten\n",
        },
        { file: DRAFT_PLUGIN, text: "rewritten\n" },
        {
          file: SHARED_NAMES,
          text: "rewritten\n",
        },
      ]),
    );
  });

  it("rewrites the imports of the files a shared piece folder moves, naming each file by where it was and where it goes", () => {
    const moved = new Map([
      ["acme/mechanisms/eslint/ACME-1/plugin.ts", CONSOLE_PLUGIN],
      ["acme/mechanisms/eslint/ACME-1/plugin.test.ts", CONSOLE_PLUGIN_TEST],
      ["acme/mechanisms/eslint/ACME-1/draft.ts", DRAFT_PLUGIN],
      ["acme/mechanisms/eslint/ACME-1/helpers/names.ts", SHARED_NAMES],
    ]);
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const draftClause = createClauseAddress("acme/ACME-1#draft-calls");
    assert(draftClause.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const root = createRepoPath("acme");
    assert(root.outcome === "ok");
    const namesFile = createRepoPath("acme/version-two-names.json");
    assert(namesFile.outcome === "ok");
    const disciplineFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(disciplineFile.outcome === "ok");
    const pieceFile = createRepoPath("acme/mechanisms/eslint/ACME-1/piece.json");
    assert(pieceFile.outcome === "ok");
    const caseFile = createRepoPath("src/a.ts");
    assert(caseFile.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/eslint/ACME-1");
    assert(folder.outcome === "ok");
    const plugin = createRepoPath("plugin.ts");
    assert(plugin.outcome === "ok");
    const names = createRepoPath("helpers/names.ts");
    assert(names.outcome === "ok");
    const pluginTest = createRepoPath("plugin.test.ts");
    assert(pluginTest.outcome === "ok");
    const draftModule = createRepoPath("draft.ts");
    assert(draftModule.outcome === "ok");
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const sharingLayout = createSharingLayout({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause: consoleClause.value,
      draftClause: draftClause.value,
      checkNames: {
        directConsole: directConsole.value,
        consoleCalls: consoleCalls.value,
        draftCalls: draftCalls.value,
      },
      layoutPaths: {
        root: root.value,
        namesFile: namesFile.value,
        disciplineFile: disciplineFile.value,
        pieceFile: pieceFile.value,
        caseFile: caseFile.value,
      },
      piecePaths: {
        folder: folder.value,
        plugin: plugin.value,
        names: names.value,
        pluginTest: pluginTest.value,
        draftModule: draftModule.value,
      },
    });
    const importsRewrittenOf = vi
      .fn<ImportsRewrittenOf>()
      .mockReturnValue({ outcome: "ok", value: "rewritten\n" });

    teamLayoutPlanOf({
      layouts: [sharingLayout],
      ...UNREAD_PLAN_INPUTS,
      importsRewrittenOf,
    });

    expect(importsRewrittenOf).toHaveBeenCalledWith({
      text: 'import { names } from "./helpers/names.ts";\n',
      file: "acme/mechanisms/eslint/ACME-1/draft.ts",
      movedTo: DRAFT_PLUGIN,
      folder: "acme/mechanisms/eslint/ACME-1",
      moved,
    });
  });

  it("refuses a shared piece folder whose imports the rewriter cannot follow, naming the folder, the file and the line", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const draftClause = createClauseAddress("acme/ACME-1#draft-calls");
    assert(draftClause.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const root = createRepoPath("acme");
    assert(root.outcome === "ok");
    const namesFile = createRepoPath("acme/version-two-names.json");
    assert(namesFile.outcome === "ok");
    const disciplineFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(disciplineFile.outcome === "ok");
    const pieceFile = createRepoPath("acme/mechanisms/eslint/ACME-1/piece.json");
    assert(pieceFile.outcome === "ok");
    const caseFile = createRepoPath("src/a.ts");
    assert(caseFile.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/eslint/ACME-1");
    assert(folder.outcome === "ok");
    const plugin = createRepoPath("plugin.ts");
    assert(plugin.outcome === "ok");
    const names = createRepoPath("helpers/names.ts");
    assert(names.outcome === "ok");
    const pluginTest = createRepoPath("plugin.test.ts");
    assert(pluginTest.outcome === "ok");
    const draftModule = createRepoPath("draft.ts");
    assert(draftModule.outcome === "ok");
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const sharingLayout = createSharingLayout({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause: consoleClause.value,
      draftClause: draftClause.value,
      checkNames: {
        directConsole: directConsole.value,
        consoleCalls: consoleCalls.value,
        draftCalls: draftCalls.value,
      },
      layoutPaths: {
        root: root.value,
        namesFile: namesFile.value,
        disciplineFile: disciplineFile.value,
        pieceFile: pieceFile.value,
        caseFile: caseFile.value,
      },
      piecePaths: {
        folder: folder.value,
        plugin: plugin.value,
        names: names.value,
        pluginTest: pluginTest.value,
        draftModule: draftModule.value,
      },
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
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const draftClause = createClauseAddress("acme/ACME-1#draft-calls");
    assert(draftClause.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const root = createRepoPath("acme");
    assert(root.outcome === "ok");
    const namesFile = createRepoPath("acme/version-two-names.json");
    assert(namesFile.outcome === "ok");
    const disciplineFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(disciplineFile.outcome === "ok");
    const pieceFile = createRepoPath("acme/mechanisms/eslint/ACME-1/piece.json");
    assert(pieceFile.outcome === "ok");
    const caseFile = createRepoPath("src/a.ts");
    assert(caseFile.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/eslint/ACME-1");
    assert(folder.outcome === "ok");
    const plugin = createRepoPath("plugin.ts");
    assert(plugin.outcome === "ok");
    const names = createRepoPath("helpers/names.ts");
    assert(names.outcome === "ok");
    const fixtures = createLayoutFixtures({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause: consoleClause.value,
      draftClause: draftClause.value,
      paths: {
        root: root.value,
        namesFile: namesFile.value,
        disciplineFile: disciplineFile.value,
        pieceFile: pieceFile.value,
        caseFile: caseFile.value,
        folder: folder.value,
        plugin: plugin.value,
        names: names.value,
      },
    });
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const layout = createNamedLayout({
      ...fixtures,
      directConsole: directConsole.value,
      consoleCalls: consoleCalls.value,
      draftCalls: draftCalls.value,
    });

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
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const draftClause = createClauseAddress("acme/ACME-1#draft-calls");
    assert(draftClause.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const root = createRepoPath("acme");
    assert(root.outcome === "ok");
    const namesFile = createRepoPath("acme/version-two-names.json");
    assert(namesFile.outcome === "ok");
    const disciplineFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(disciplineFile.outcome === "ok");
    const pieceFile = createRepoPath("acme/mechanisms/eslint/ACME-1/piece.json");
    assert(pieceFile.outcome === "ok");
    const caseFile = createRepoPath("src/a.ts");
    assert(caseFile.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/eslint/ACME-1");
    assert(folder.outcome === "ok");
    const plugin = createRepoPath("plugin.ts");
    assert(plugin.outcome === "ok");
    const names = createRepoPath("helpers/names.ts");
    assert(names.outcome === "ok");
    const fixtures = createLayoutFixtures({
      edition: firstEdition.value,
      acme: acme.value,
      consoleClause: consoleClause.value,
      draftClause: draftClause.value,
      paths: {
        root: root.value,
        namesFile: namesFile.value,
        disciplineFile: disciplineFile.value,
        pieceFile: pieceFile.value,
        caseFile: caseFile.value,
        folder: folder.value,
        plugin: plugin.value,
        names: names.value,
      },
    });
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const layout = createNamedLayout({
      ...fixtures,
      directConsole: directConsole.value,
      consoleCalls: consoleCalls.value,
      draftCalls: draftCalls.value,
    });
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
