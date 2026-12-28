import { assert, describe, expect, it, vi } from "vitest";

import type {
  DirectoryEntry,
  DirectoryPort,
} from "../../../application/ports/file-system/directory-port.ts";
import type {
  FileReadResult,
  FileTextPort,
} from "../../../application/ports/file-system/file-text-port.ts";
import type { RecordKind } from "../../../domain/language-layer/symptom-catalogue.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../domain/repository/absolute-paths.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { RuleSetName } from "../../../domain/rule-set/identifier-types.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { createClauseId } from "../../../domain/rule-set/upgrade/create-clause-id.ts";
import { createDisciplineId } from "../../../domain/rule-set/upgrade/create-discipline-id.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/upgrade/selection/selection-file.ts";
import { createPathPort } from "../../node/path-port.ts";
import {
  readVersionOneTeamLayout,
  findUsedTeamRuleSets,
  readVersionOneTeamLayouts,
} from "./version-one-team-layout.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const REPO = "/repo";

const INSTALL = "/install";

const ROOT = "/repo/acme";

const ACME_FOLDER = "acme";

const createAcme = (request: { readonly acme: RuleSetName; readonly path: RepoPath }) =>
  ({ name: request.acme, location: { location: "folder", path: request.path } }) as const;

const DISCIPLINE =
  '{ "version": 1, "id": "ACME-1", "clauses": [{ "kind": "mechanical", "id": "scratch-files", "summary": "no scratch file is committed", "mechanisms": ["audit"], "anchor": { "kind": "file" }, "cases": { "flag": [{ "name": "scratch", "fileName": "src/a.scratch.ts", "source": "x", "expectedLines": [1] }], "allow": [{ "name": "kept", "fileName": "src/a.ts", "source": "x", "expectedLines": [] }] } }, { "kind": "judgement", "id": "naming", "summary": "names say what they hold", "enforcedBy": "review" }] }';

const PIECE =
  '{ "version": 1, "discipline": "ACME-1", "mechanism": "audit", "clauses": [{ "clause": "scratch-files", "settings": { "module": "scratch.ts" } }] }';

const MODULE = "export const check = {};\n";

const NAMES_WITH = (clauses: string): string =>
  `{ "clauses": ${clauses}, "symptoms": { "scratch-file": { "title": "Scratch file", "group": "Repository health", "mayIndicate": [{ "case": "changes-a-repository", "points": [{ "principle": "repository-ready" }] }], "breachUsuallySits": "in the commit", "seenBy": ["files"], "recipes": [], "correctUses": [] } }, "cases": {}, "principles": {}, "rules": {} }`;

const NAMES = NAMES_WITH(
  '{ "ACME-1#scratch-files": { "check": "scratch-file#scratch-files", "title": "Scratch files" } }',
);

const HELPER = "export const scratch = /\\.scratch\\./;\n";

const FILES: Readonly<Record<string, FileReadResult>> = {
  "/repo/acme/rules/ACME-1/discipline.json": { outcome: "ok", value: DISCIPLINE },
  "/repo/acme/mechanisms/audit/ACME-1/piece.json": { outcome: "ok", value: PIECE },
  "/repo/acme/mechanisms/audit/ACME-1/scratch.ts": { outcome: "ok", value: MODULE },
  "/repo/acme/mechanisms/audit/ACME-1/helpers/pattern.ts": { outcome: "ok", value: HELPER },
};

const TOOL_RECORD_KINDS: readonly RecordKind[] = [
  {
    name: "authorised-location",
    title: "Authorised location",
    phrase: "an authorised location",
    todaysFormat: "authorised-location",
  },
  { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "file-carve-out" },
];

const LISTINGS: Readonly<Record<string, readonly DirectoryEntry[]>> = {
  "/repo/acme": [
    { name: "mechanisms", kind: "directory" },
    { name: "rules", kind: "directory" },
  ],
  "/repo/acme/rules": [{ name: "ACME-1", kind: "directory" }],
  "/repo/acme/rules/ACME-1": [{ name: "discipline.json", kind: "file" }],
  "/repo/acme/mechanisms/audit/ACME-1": [
    { name: "piece.json", kind: "file" },
    { name: "scratch.ts", kind: "file" },
    { name: "helpers", kind: "directory" },
  ],
  "/repo/acme/mechanisms/audit/ACME-1/helpers": [{ name: "pattern.ts", kind: "file" }],
};

const createListedSources = (request: {
  readonly files: Readonly<Record<string, FileReadResult>>;
  readonly extraPresent?: Readonly<Record<string, "present">>;
  readonly listings: Readonly<Record<string, readonly DirectoryEntry[]>>;
}) => {
  const { files } = request;
  const listings = { ...LISTINGS, ...request.listings };
  const present: Readonly<Record<string, "present" | "absent">> = {
    "/repo/acme": "present",
    "/repo/acme/rules": "present",
    "/repo/acme/rules/ACME-1": "present",
    "/repo/acme/rules/ACME-1/discipline.json": "present",
    "/repo/acme/mechanisms/audit/ACME-1": "present",
    "/repo/acme/mechanisms/audit/ACME-1/piece.json": "present",
    "/repo/acme/mechanisms/audit/ACME-1/scratch.ts": "present",
    "/repo/acme/mechanisms/audit/ACME-1/helpers": "present",
    "/repo/acme/mechanisms/audit/ACME-1/helpers/pattern.ts": "present",
    ...request.extraPresent,
  };
  const exists: FileTextPort["exists"] = ({ path }) => {
    const { [path]: presence = "absent" } = present;
    return presence;
  };
  const read: FileTextPort["read"] = ({ path }) => {
    const missing: FileReadResult = {
      outcome: "failed",
      error: { kind: "unreadable", path, detail: "ENOENT" },
    };
    const { [path]: document = missing } = files;
    return document;
  };
  const list: DirectoryPort["list"] = ({ path }) => {
    const { [path]: entries = [] } = listings;
    return { outcome: "ok", value: entries };
  };
  const fileText: FileTextPort = { exists, read, write: vi.fn<FileTextPort["write"]>() };
  const directory: DirectoryPort = { list, create: vi.fn<DirectoryPort["create"]>() };
  return {
    fileText,
    directory,
    path: PATH,
    toolRecordKinds: TOOL_RECORD_KINDS,
  };
};

const createHeldSources = (
  files: Readonly<Record<string, FileReadResult>>,
  extraPresent: Readonly<Record<string, "present">> = {},
) =>
  createListedSources({
    files,
    listings: {},
    extraPresent,
  });

const SCRATCH_CLAUSE = {
  ruleSet: { name: "acme" },
  discipline: "ACME-1",
  clause: "scratch-files",
};

const SCRATCH = {
  clause: SCRATCH_CLAUSE,
  naming: {
    naming: "named",
    check: { symptom: "scratch-file", check: "scratch-files" },
    title: "Scratch files",
  },
  summary: "no scratch file is committed",
  anchor: { kind: "file" },
  exceptions: "allowed",
  cases: {
    flag: [{ name: "scratch", fileName: "src/a.scratch.ts", source: "x", expectedLines: [1] }],
    allow: [{ name: "kept", fileName: "src/a.ts", source: "x", expectedLines: [] }],
  },
  pieces: [
    {
      mechanism: "walker",
      settings: { module: "scratch.ts" },
      checkSettings: {},
      editions: { declared: ["1"], default: "1", latest: "1" },
      folder: "acme/mechanisms/audit/ACME-1",
      module: "scratch.ts",
      files: [
        { file: "scratch.ts", text: MODULE },
        { file: "helpers/pattern.ts", text: HELPER },
      ],
    },
  ],
};

const LAYOUT = {
  ruleSet: { name: "acme" },
  location: { location: "folder", path: "acme" },
  namesFile: "acme/version-two-names.json",
  clauses: [SCRATCH],
  definitions: [
    {
      kind: "symptom",
      name: "scratch-file",
      title: "Scratch file",
      facts: {
        group: "Repository health",
        mayIndicate: [
          { case: "changes-a-repository", points: [{ principle: "repository-ready" }] },
        ],
        breachUsuallySits: "in the commit",
        seenBy: ["files"],
        recipes: [],
        correctUses: [],
      },
      refers: [
        { kind: "case", name: "changes-a-repository" },
        { kind: "principle", name: "repository-ready" },
      ],
    },
  ],
  versionOneFiles: ["acme/rules/ACME-1/discipline.json", "acme/mechanisms/audit/ACME-1/piece.json"],
};

describe("readVersionOneTeamLayout", () => {
  it("reads each mechanical clause with its name, summary, cases and piece, every file of the piece's folder, the team's definitions, and the version 1 files", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");

    const layout = readVersionOneTeamLayout({
      ...createHeldSources(
        { ...FILES, "/repo/acme/version-two-names.json": { outcome: "ok", value: NAMES } },
        { "/repo/acme/version-two-names.json": "present" },
      ),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      ruleSet: createAcme({ acme: acme.value, path: acmeFolder.value }),
      root: root.value,
    });

    expect(layout).toEqual({ outcome: "ok", value: LAYOUT });
  });

  it("leaves a clause unnamed when the rule set holds no names file", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");

    const layout = readVersionOneTeamLayout({
      ...createHeldSources(FILES),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      ruleSet: createAcme({ acme: acme.value, path: acmeFolder.value }),
      root: root.value,
    });

    expect(layout).toEqual({
      outcome: "ok",
      value: {
        ...LAYOUT,
        clauses: [{ ...SCRATCH, naming: { naming: "unnamed" } }],
        definitions: [],
      },
    });
  });

  it("refuses a name given to no mechanical clause of the rule set", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");

    const layout = readVersionOneTeamLayout({
      ...createHeldSources(
        {
          ...FILES,
          "/repo/acme/version-two-names.json": {
            outcome: "ok",
            value: NAMES_WITH(
              '{ "ACME-1#scratch-files": { "check": "scratch-file#scratch-files", "title": "Scratch files" }, "ACME-1#naming": { "check": "naming#naming", "title": "Naming" } }',
            ),
          },
        },
        { "/repo/acme/version-two-names.json": "present" },
      ),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      ruleSet: createAcme({ acme: acme.value, path: acmeFolder.value }),
      root: root.value,
    });

    expect(layout).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: "/repo/acme/version-two-names.json",
        fault: { kind: "name-without-clause", name: "ACME-1#naming", ruleSet: "acme" },
      },
    });
  });
  it("reads a piece folder several clauses share as each clause's piece, with that clause's own module", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");

    const sharing =
      '{ "version": 1, "id": "ACME-1", "clauses": [{ "kind": "mechanical", "id": "scratch-files", "summary": "no scratch file is committed", "mechanisms": ["audit"], "anchor": { "kind": "file" }, "cases": { "flag": [{ "name": "scratch", "fileName": "src/a.scratch.ts", "source": "x", "expectedLines": [1] }], "allow": [{ "name": "kept", "fileName": "src/a.ts", "source": "x", "expectedLines": [] }] } }, { "kind": "mechanical", "id": "draft-files", "summary": "no draft file is committed", "mechanisms": ["audit"], "anchor": { "kind": "file" }, "cases": { "flag": [{ "name": "scratch", "fileName": "src/a.scratch.ts", "source": "x", "expectedLines": [1] }], "allow": [{ "name": "kept", "fileName": "src/a.ts", "source": "x", "expectedLines": [] }] } }] }';
    const sharedPiece =
      '{ "version": 1, "discipline": "ACME-1", "mechanism": "audit", "clauses": [{ "clause": "scratch-files", "settings": { "module": "scratch.ts" } }, { "clause": "draft-files", "settings": { "module": "helpers/pattern.ts" } }] }';
    const [scratchPiece] = SCRATCH.pieces;
    assert.isDefined(scratchPiece);
    const unnamed = { naming: "unnamed" };

    const layout = readVersionOneTeamLayout({
      ...createHeldSources({
        ...FILES,
        "/repo/acme/rules/ACME-1/discipline.json": { outcome: "ok", value: sharing },
        "/repo/acme/mechanisms/audit/ACME-1/piece.json": { outcome: "ok", value: sharedPiece },
      }),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      ruleSet: createAcme({ acme: acme.value, path: acmeFolder.value }),
      root: root.value,
    });

    expect(layout).toEqual({
      outcome: "ok",
      value: {
        ...LAYOUT,
        clauses: [
          { ...SCRATCH, naming: unnamed },
          {
            ...SCRATCH,
            clause: { ...SCRATCH_CLAUSE, clause: "draft-files" },
            naming: unnamed,
            summary: "no draft file is committed",
            pieces: [
              {
                ...scratchPiece,
                module: "helpers/pattern.ts",
                settings: { module: "helpers/pattern.ts" },
              },
            ],
          },
        ],
        definitions: [],
      },
    });
  });

  it("refuses Oxlint as a version one piece mechanism", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");

    const layout = readVersionOneTeamLayout({
      ...createHeldSources({
        ...FILES,
        "/repo/acme/mechanisms/audit/ACME-1/piece.json": {
          outcome: "ok",
          value:
            '{ "version": 1, "discipline": "ACME-1", "mechanism": "oxlint", "clauses": [{ "clause": "scratch-files", "settings": { "module": "check.ts" } }] }',
        },
      }),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      ruleSet: createAcme({ acme: acme.value, path: acmeFolder.value }),
      root: root.value,
    });

    expect(layout).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: "/repo/acme/mechanisms/audit/ACME-1/piece.json",
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["mechanism"],
              refusal: { kind: "value-not-allowed", allowed: ["walker", "eslint", "audit"] },
            },
          ],
        },
      },
    });
  });

  it.each([
    { name: "file", entry: { name: "odd\\name.ts", kind: "file" } },
    { name: "folder", entry: { name: "odd\\name.ts", kind: "directory" } },
  ] as const)("refuses a piece's $name whose name is no repository path", ({ entry }) => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const roots = { repoRoot: REPO, installRoot: INSTALL, root: ROOT };
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot, root } = roots;
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");

    const layout = readVersionOneTeamLayout({
      ...createListedSources({
        files: FILES,
        listings: { "/repo/acme/mechanisms/audit/ACME-1/helpers": [entry] },
      }),
      repoRoot,
      installRoot,
      ruleSet: createAcme({ acme: acme.value, path: acmeFolder.value }),
      root,
    });

    expect(layout).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: "/repo/acme/mechanisms/audit/ACME-1",
        fault: { kind: "path-not-in-repository", file: "helpers/odd\\name.ts" },
      },
    });
  });

  it("refuses a piece whose settings name no module", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");

    const layout = readVersionOneTeamLayout({
      ...createHeldSources({
        ...FILES,
        "/repo/acme/mechanisms/audit/ACME-1/piece.json": {
          outcome: "ok",
          value:
            '{ "version": 1, "discipline": "ACME-1", "mechanism": "audit", "clauses": [{ "clause": "scratch-files", "settings": {} }] }',
        },
      }),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      ruleSet: createAcme({ acme: acme.value, path: acmeFolder.value }),
      root: root.value,
    });

    expect(layout).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: "/repo/acme/mechanisms/audit/ACME-1/piece.json",
        fault: { kind: "piece-module-missing", clause: "scratch-files" },
      },
    });
  });
});

const createSelection = (request: {
  readonly acme: RuleSetName;
  readonly acmeFolder: RepoPath;
}): ConsumerSelectionFile => ({
  version: 1,
  ruleSets: [[request.acme, { location: "folder", path: request.acmeFolder }]],
  clauses: createMemberClauseIndex({ members: [] }),
  exclude: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "required",
  reportOutput: "full",
  assessment: { forfeiture: "this-run" },
  clauseSettings: createMemberClauseIndex({ members: [] }),
  checkEditions: "pinned",
});

describe("readVersionOneTeamLayouts", () => {
  it("reads the layout of a used team rule set still in the version 1 layout", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const acmeScratchFiles = createClauseAddress("acme/ACME-1#scratch-files");
    assert(acmeScratchFiles.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");

    const layouts = readVersionOneTeamLayouts({
      ...createHeldSources(
        { ...FILES, "/repo/acme/version-two-names.json": { outcome: "ok", value: NAMES } },
        { "/repo/acme/version-two-names.json": "present" },
      ),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      selection: {
        ...createSelection({ acme: acme.value, acmeFolder: acmeFolder.value }),
        clauses: createMemberClauseIndex({
          members: [
            { clause: acmeScratchFiles.value, choice: { state: "run", mechanism: "walker" } },
          ],
        }),
      },
    });

    expect(layouts).toEqual({ outcome: "ok", value: [LAYOUT] });
  });

  it("refuses a used team rule set whose version 1 discipline files sit beside version 2 items, naming the files a stopped upgrade left", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const acmeScratchFiles = createClauseAddress("acme/ACME-1#scratch-files");
    assert(acmeScratchFiles.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");

    const layouts = readVersionOneTeamLayouts({
      ...createListedSources({
        files: {
          ...FILES,
          "/repo/acme/rules/principles/repository-ready.md": {
            outcome: "ok",
            value: "# Repository ready\n",
          },
          "/repo/acme/rules/principles/repository-ready.json": { outcome: "ok", value: "{}\n" },
        },
        extraPresent: {
          "/repo/acme/rules/principles": "present",
          "/repo/acme/rules/principles/repository-ready.md": "present",
          "/repo/acme/rules/principles/repository-ready.json": "present",
        },
        listings: {
          "/repo/acme/rules": [
            { name: "ACME-1", kind: "directory" },
            { name: "principles", kind: "directory" },
          ],
          "/repo/acme/rules/principles": [
            { name: "repository-ready.json", kind: "file" },
            { name: "repository-ready.md", kind: "file" },
          ],
        },
      }),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      selection: {
        ...createSelection({ acme: acme.value, acmeFolder: acmeFolder.value }),
        clauses: createMemberClauseIndex({
          members: [
            { clause: acmeScratchFiles.value, choice: { state: "run", mechanism: "walker" } },
          ],
        }),
      },
    });

    expect(layouts).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-half-upgraded",
        path: "/repo/acme",
        files: ["/repo/acme/rules/ACME-1/discipline.json"],
      },
    });
  });

  it("refuses a used team rule set whose version 1 names are malformed, naming their file", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const acmeScratchFiles = createClauseAddress("acme/ACME-1#scratch-files");
    assert(acmeScratchFiles.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");
    const names = "/repo/acme/rules/version-one-names.json";

    const layouts = readVersionOneTeamLayouts({
      ...createHeldSources(
        { ...FILES, [names]: { outcome: "ok", value: '{ "version": 1, "clauses": [] }' } },
        { [names]: "present" },
      ),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      selection: {
        ...createSelection({ acme: acme.value, acmeFolder: acmeFolder.value }),
        clauses: createMemberClauseIndex({
          members: [
            { clause: acmeScratchFiles.value, choice: { state: "run", mechanism: "walker" } },
          ],
        }),
      },
    });

    expect(layouts).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: names,
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "field-refused", path: ["recordKinds"], refusal: { kind: "missing" } }],
        },
      },
    });
  });

  it("reads no team rule set the selection does not use", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");

    const layouts = readVersionOneTeamLayouts({
      ...createHeldSources(FILES),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      selection: createSelection({ acme: acme.value, acmeFolder: acmeFolder.value }),
    });

    expect(layouts).toEqual({
      outcome: "ok",
      value: [],
    });
  });
});

describe("findUsedTeamRuleSets", () => {
  it("takes the declared team rule sets a clause uses, and never Hone's own", () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const unusedRuleSet = createRuleSetName("unused");
    assert(unusedRuleSet.outcome === "ok");
    const cd1 = createDisciplineId("CD-1");
    assert(cd1.outcome === "ok");
    const castsClause = createClauseId("casts");
    assert(castsClause.outcome === "ok");
    const acme1 = createDisciplineId("ACME-1");
    assert(acme1.outcome === "ok");
    const scratchFiles = createClauseId("scratch-files");
    assert(scratchFiles.outcome === "ok");
    const acme = createRepoPath("acme");
    assert(acme.outcome === "ok");
    const unused = createRepoPath("unused");
    assert(unused.outcome === "ok");
    const selection: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [
        [acmeRuleSet.value, { location: "folder", path: acme.value }],
        [unusedRuleSet.value, { location: "folder", path: unused.value }],
      ],
      clauses: createMemberClauseIndex({
        members: [
          {
            clause: { ruleSet: "hone", discipline: cd1.value, clause: castsClause.value },
            choice: { state: "run", mechanism: "walker" },
          },
          {
            clause: {
              ruleSet: { name: acmeRuleSet.value },
              discipline: acme1.value,
              clause: scratchFiles.value,
            },
            choice: { state: "run", mechanism: "walker" },
          },
        ],
      }),
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: createMemberClauseIndex({ members: [] }),
      checkEditions: "pinned",
    };

    const used = findUsedTeamRuleSets(selection);

    expect(used).toEqual([
      { name: acmeRuleSet.value, location: { location: "folder", path: acme.value } },
    ]);
  });
});
