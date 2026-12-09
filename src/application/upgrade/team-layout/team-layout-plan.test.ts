import { assert, describe, expect, it, vi } from "vitest";

import { createCatalogueName } from "../../../domain/language-layer/catalogue-name.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
import type {
  ImportsRewrittenOf,
  CreateItemFileTexts,
  TeamDefinition,
  VersionOneTeamClause,
  VersionOneTeamLayout,
} from "../../ports/upgrade/version-one-team-layout.ts";
import { teamLayoutPlanOf } from "./team-layout-plan.ts";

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

const CONSOLE_CLAUSE = {
  ruleSet: { name: ruleSetNameOf("acme") },
  discipline: disciplineIdOf("ACME-1"),
  clause: clauseIdOf("console-calls"),
};

const DRAFT_CLAUSE = {
  ruleSet: { name: ruleSetNameOf("acme") },
  discipline: disciplineIdOf("ACME-1"),
  clause: clauseIdOf("draft-calls"),
};

const createConsole = (edition: Edition) =>
  ({
    clause: CONSOLE_CLAUSE,
    summary: "no direct console output",
    anchor: { kind: "keyword", keyword: "console" },
    exceptions: "allowed",
    cases: {
      flag: [
        {
          name: "log",
          fileName: repoPathOf("src/a.ts"),
          source: "console.log(1);\n",
          expectedLines: [1],
        },
      ],
      allow: [],
    },
    pieces: [
      {
        mechanism: "eslint",
        settings: { pluginNamespace: "acme", pluginModule: "plugin.ts", rule: "no-console" },
        checkSettings: {},
        editions: { declared: [edition], default: edition, latest: edition },
        folder: repoPathOf("acme/mechanisms/eslint/ACME-1"),
        module: repoPathOf("plugin.ts"),
        files: [
          { file: repoPathOf("plugin.ts"), text: "export default {};\n" },
          { file: repoPathOf("helpers/names.ts"), text: "export const names = [];\n" },
        ],
      },
    ],
  }) satisfies Omit<VersionOneTeamClause, "naming">;

const DRAFT = {
  clause: DRAFT_CLAUSE,
  summary: "no draft output",
  anchor: { kind: "file" },
  exceptions: "refused",
  cases: { flag: [], allow: [] },
  pieces: [],
} satisfies Omit<VersionOneTeamClause, "naming">;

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
  refers: [{ kind: "principle", name: "repository-ready" }],
};

const SYMPTOM: TeamDefinition = {
  kind: "symptom",
  name: "direct-console",
  title: "Direct console",
  facts: { group: "Repository health" },
  refers: [
    { kind: "case", name: "changes-a-repository" },
    { kind: "principle", name: "repository-ready" },
  ],
};

const CONSOLE_NAMING = { naming: "named", title: "Console calls" } as const;

const DRAFT_NAMING = { naming: "named", title: "Draft calls" } as const;

const LAYOUT = {
  ruleSet: { name: ruleSetNameOf("acme") },
  location: { location: "folder", path: repoPathOf("acme") },
  namesFile: repoPathOf("acme/version-two-names.json"),
  definitions: [PRINCIPLE, CASE, SYMPTOM],
  versionOneFiles: [
    repoPathOf("acme/rules/ACME-1/discipline.json"),
    repoPathOf("acme/mechanisms/eslint/ACME-1/piece.json"),
  ],
} satisfies Omit<VersionOneTeamLayout, "clauses">;

const SHARED_FOLDER = repoPathOf("acme/mechanisms/eslint/ACME-1");

const SHARED_FILES = [
  { file: repoPathOf("plugin.ts"), text: 'import { names } from "./helpers/names.ts";\n' },
  { file: repoPathOf("plugin.test.ts"), text: 'import plugin from "./plugin.ts";\n' },
  { file: repoPathOf("draft.ts"), text: 'import { names } from "./helpers/names.ts";\n' },
  { file: repoPathOf("helpers/names.ts"), text: "export const names = [];\n" },
];

const createDraftSharingPieces = (edition: Edition): VersionOneTeamClause["pieces"] => [
  {
    mechanism: "eslint",
    settings: { pluginNamespace: "acme", pluginModule: "draft.ts", rule: "no-draft" },
    checkSettings: {},
    editions: { declared: [edition], default: edition, latest: edition },
    folder: SHARED_FOLDER,
    module: repoPathOf("draft.ts"),
    files: SHARED_FILES,
  },
];

const createConsoleSharingPieces = (edition: Edition): VersionOneTeamClause["pieces"] => [
  { ...createConsole(edition).pieces[0], files: SHARED_FILES },
];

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

describe("teamLayoutPlanOf", () => {
  it("writes the team's definitions, a page per check, the clauses' version 1 names, and each piece's folder through the import rewriter with its examples", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const console = createConsole(firstEdition.value);
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const consoleCheck = { symptom: directConsole.value, check: consoleCalls.value };
    const draftCheck = { symptom: directConsole.value, check: draftCalls.value };
    const layout: VersionOneTeamLayout = {
      ...LAYOUT,
      clauses: [
        { ...console, naming: { ...CONSOLE_NAMING, check: consoleCheck } },
        { ...DRAFT, naming: { ...DRAFT_NAMING, check: draftCheck } },
      ],
    };

    const plan = teamLayoutPlanOf({
      layouts: [layout],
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
    const console = createConsole(firstEdition.value);
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const consoleCheck = { symptom: directConsole.value, check: consoleCalls.value };
    const draftCheck = { symptom: directConsole.value, check: draftCalls.value };
    const layout: VersionOneTeamLayout = {
      ...LAYOUT,
      clauses: [
        { ...console, naming: { ...CONSOLE_NAMING, check: consoleCheck } },
        { ...DRAFT, naming: { ...DRAFT_NAMING, check: draftCheck } },
      ],
    };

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
    const plan = teamLayoutPlanOf({
      layouts: [{ ...LAYOUT, location: { location: "repo-root" }, clauses: [] }],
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
    const console = createConsole(firstEdition.value);
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const draftCheck = { symptom: directConsole.value, check: draftCalls.value };
    const draft: VersionOneTeamClause = {
      ...DRAFT,
      naming: { ...DRAFT_NAMING, check: draftCheck },
    };

    const plan = teamLayoutPlanOf({
      layouts: [
        {
          ...LAYOUT,
          clauses: [{ ...console, naming: { naming: "unnamed" } }, draft],
          definitions: [SYMPTOM],
        },
        {
          ...LAYOUT,
          ruleSet: { name: ruleSetNameOf("docs") },
          namesFile: repoPathOf("docs/version-two-names.json"),
          clauses: [{ ...DRAFT, naming: { naming: "unnamed" } }],
          definitions: [],
        },
      ],
      toolChecks: [],
      createItemFileTexts,
      importsRewrittenOf: importsRewritten,
    });

    expect(plan).toEqual({
      outcome: "failed",
      error: {
        kind: "team-names-missing",
        missing: [
          { missing: "clause", clause: CONSOLE_CLAUSE, namesFile: "acme/version-two-names.json" },
          {
            missing: "definition",
            definition: { kind: "case", name: "changes-a-repository" },
            namesFile: "acme/version-two-names.json",
          },
          {
            missing: "definition",
            definition: { kind: "principle", name: "repository-ready" },
            namesFile: "acme/version-two-names.json",
          },
          { missing: "clause", clause: DRAFT_CLAUSE, namesFile: "docs/version-two-names.json" },
        ],
      },
    });
  });

  it("refuses a symptom a named clause sees that the names file does not define", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const console = createConsole(firstEdition.value);
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const consoleCheck = { symptom: directConsole.value, check: consoleCalls.value };
    const draftCheck = { symptom: directConsole.value, check: draftCalls.value };
    const layout: VersionOneTeamLayout = {
      ...LAYOUT,
      clauses: [
        { ...console, naming: { ...CONSOLE_NAMING, check: consoleCheck } },
        { ...DRAFT, naming: { ...DRAFT_NAMING, check: draftCheck } },
      ],
    };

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

  it("moves each clause's module and its test to the clause's own check, the rest of a shared piece folder once to the first clause by name, and rewrites the moved files' imports", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const draftSharingPieces = createDraftSharingPieces(firstEdition.value);
    const console = createConsole(firstEdition.value);
    const consoleSharingPieces = createConsoleSharingPieces(firstEdition.value);
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const consoleCheck = { symptom: directConsole.value, check: consoleCalls.value };
    const draftCheck = { symptom: directConsole.value, check: draftCalls.value };
    const sharingLayout: VersionOneTeamLayout = {
      ...LAYOUT,
      clauses: [
        { ...DRAFT, naming: { ...DRAFT_NAMING, check: draftCheck }, pieces: draftSharingPieces },
        {
          ...console,
          naming: { ...CONSOLE_NAMING, check: consoleCheck },
          pieces: consoleSharingPieces,
        },
      ],
    };
    const importsRewrittenOf = vi
      .fn<ImportsRewrittenOf>()
      .mockReturnValue({ outcome: "ok", value: "rewritten\n" });

    const plan = teamLayoutPlanOf({
      layouts: [sharingLayout],
      toolChecks: [],
      createItemFileTexts,
      importsRewrittenOf,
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
          {
            file: "acme/engines/eslint/direct-console/draft-calls/draft.ts",
            text: "rewritten\n",
          },
          {
            file: "acme/engines/eslint/direct-console/console-calls/helpers/names.ts",
            text: "rewritten\n",
          },
        ]),
      },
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
    const draftSharingPieces = createDraftSharingPieces(firstEdition.value);
    const console = createConsole(firstEdition.value);
    const consoleSharingPieces = createConsoleSharingPieces(firstEdition.value);
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const consoleCheck = { symptom: directConsole.value, check: consoleCalls.value };
    const draftCheck = { symptom: directConsole.value, check: draftCalls.value };
    const sharingLayout: VersionOneTeamLayout = {
      ...LAYOUT,
      clauses: [
        { ...DRAFT, naming: { ...DRAFT_NAMING, check: draftCheck }, pieces: draftSharingPieces },
        {
          ...console,
          naming: { ...CONSOLE_NAMING, check: consoleCheck },
          pieces: consoleSharingPieces,
        },
      ],
    };

    const plan = teamLayoutPlanOf({
      layouts: [sharingLayout],
      toolChecks: [],
      createItemFileTexts,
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
    const console = createConsole(firstEdition.value);
    const createItemFileTexts = vi.fn<CreateItemFileTexts>().mockReturnValue(ITEM_FILE_TEXTS);
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const consoleCheck = { symptom: directConsole.value, check: consoleCalls.value };
    const draftCheck = { symptom: directConsole.value, check: draftCalls.value };
    const layout: VersionOneTeamLayout = {
      ...LAYOUT,
      clauses: [
        { ...console, naming: { ...CONSOLE_NAMING, check: consoleCheck } },
        { ...DRAFT, naming: { ...DRAFT_NAMING, check: draftCheck } },
      ],
    };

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
            clause: CONSOLE_CLAUSE,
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
    const console = createConsole(firstEdition.value);
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const draftCalls = createCatalogueName("draft-calls");
    assert(draftCalls.outcome === "ok");
    const consoleCheck = { symptom: directConsole.value, check: consoleCalls.value };
    const draftCheck = { symptom: directConsole.value, check: draftCalls.value };
    const layout: VersionOneTeamLayout = {
      ...LAYOUT,
      clauses: [
        { ...console, naming: { ...CONSOLE_NAMING, check: consoleCheck } },
        { ...DRAFT, naming: { ...DRAFT_NAMING, check: draftCheck } },
      ],
    };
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
