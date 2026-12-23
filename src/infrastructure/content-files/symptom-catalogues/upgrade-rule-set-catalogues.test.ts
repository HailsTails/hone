import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { RecordKind } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { RuleSetName } from "../../../domain/rule-set/identifier-types.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/selection/selection-file.ts";
import { createPathPort } from "../../node/path-port.ts";
import { upgradeRuleSetCataloguesOf } from "./upgrade-rule-set-catalogues.ts";

const ACME_FOLDER = "acme";

const REPO_ROOT = "/repo";

const INSTALL_ROOT = "/install";

const TOOL_RECORD_KINDS: readonly RecordKind[] = [
  { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "file-carve-out" },
  {
    name: "authorised-location",
    title: "Authorised location",
    phrase: "an authorised location",
    todaysFormat: "authorised-location",
  },
];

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

const createUsingAcme = (request: {
  readonly acme: RuleSetName;
  readonly acmeFolder: RepoPath;
  readonly consoleCalls: ClauseAddress;
}): ConsumerSelectionFile => ({
  ...createSelection(request),
  clauses: createMemberClauseIndex({
    members: [{ clause: request.consoleCalls, choice: { state: "run", mechanism: "eslint" } }],
  }),
});

const createSources = (request: {
  readonly read: FileTextPort["read"];
  readonly selection: ConsumerSelectionFile;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly list: DirectoryPort["list"];
}) => ({
  ...request,
  fileText: {
    exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
    read: request.read,
    write: vi.fn<FileTextPort["write"]>(),
  },
  directory: { list: request.list, create: vi.fn<DirectoryPort["create"]>() },
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
  toolRecordKinds: TOOL_RECORD_KINDS,
});

const ACME_NAMES_TEXT = `{ "version": 1, "recordKinds": {}, "clauses": [{ "clause": "acme/ACME-1#console-calls", "sight": { "kind": "outside-the-cases" }, "checks": [], "review": "a reviewer reads it" }] }`;

const createAcmeReads = (request: {
  readonly clausesRead: ReturnType<FileTextPort["read"]>;
}): { readonly read: FileTextPort["read"]; readonly list: DirectoryPort["list"] } => ({
  read: vi
    .fn<FileTextPort["read"]>()
    .mockReturnValueOnce({ outcome: "ok", value: ACME_NAMES_TEXT })
    .mockReturnValueOnce({ outcome: "ok", value: "# No console\n" })
    .mockReturnValueOnce({ outcome: "ok", value: "{}" })
    .mockReturnValueOnce(request.clausesRead),
  list: vi
    .fn<DirectoryPort["list"]>()
    .mockReturnValueOnce({ outcome: "ok", value: [{ name: "principles", kind: "directory" }] })
    .mockReturnValueOnce({
      outcome: "ok",
      value: [
        { name: "no-console.md", kind: "file" },
        { name: "no-console.json", kind: "file" },
      ],
    }),
});

describe("upgradeRuleSetCataloguesOf", () => {
  it("reads no catalogue when the selection uses no team rule set", () => {
    const read = vi.fn<FileTextPort["read"]>();
    const roots = everyOk({
      entries: [REPO_ROOT, INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const sources = createSources({
      read,
      selection: createSelection({ acme: acme.value, acmeFolder: acmeFolder.value }),
      repoRoot,
      installRoot,
      list: vi.fn<DirectoryPort["list"]>(),
    });

    const catalogues = upgradeRuleSetCataloguesOf(sources);

    expect(catalogues).toEqual({ outcome: "ok", value: [] });
    expect(read).not.toHaveBeenCalled();
  });

  it("reads a used team rule set's catalogue and version 1 clauses as the team's own", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    const acmeFolder = createRepoPath(ACME_FOLDER);
    const acme = createRuleSetName("acme");
    const consoleCalls = createClauseAddress("acme/ACME-1#console-calls");
    assert(repoRoot.outcome === "ok");
    assert(installRoot.outcome === "ok");
    assert(acmeFolder.outcome === "ok");
    assert(acme.outcome === "ok");
    assert(consoleCalls.outcome === "ok");
    const sources = createSources({
      ...createAcmeReads({ clausesRead: { outcome: "ok", value: ACME_NAMES_TEXT } }),
      selection: createUsingAcme({
        acme: acme.value,
        acmeFolder: acmeFolder.value,
        consoleCalls: consoleCalls.value,
      }),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });
    const versionOneClauses = createMemberClauseIndex({
      members: [{ clause: consoleCalls.value, sight: { kind: "sees-no-symptom" }, checks: [] }],
    });

    const catalogues = upgradeRuleSetCataloguesOf(sources);

    expect(catalogues).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: { name: acme.value },
          catalogue: {
            principles: [
              {
                ruleSet: { name: acme.value },
                name: "no-console",
                title: "No console",
                sourceFile: "/repo/acme/rules/principles/no-console.md",
              },
            ],
            rules: [],
            cases: [],
            recipes: [],
            recordKinds: sources.toolRecordKinds,
            symptoms: [],
            reviewOnlyChecks: [],
            checks: [],
            namedBans: [],
          },
          versionOneClauses,
        },
      ],
    });
  });

  it("fails with the load failure when the team's version 1 clauses cannot be read after its catalogue", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    const acmeFolder = createRepoPath(ACME_FOLDER);
    const acme = createRuleSetName("acme");
    const consoleCalls = createClauseAddress("acme/ACME-1#console-calls");
    assert(repoRoot.outcome === "ok");
    assert(installRoot.outcome === "ok");
    assert(acmeFolder.outcome === "ok");
    assert(acme.outcome === "ok");
    assert(consoleCalls.outcome === "ok");
    const sources = createSources({
      ...createAcmeReads({
        clausesRead: {
          outcome: "failed",
          error: {
            kind: "unreadable",
            path: "/repo/acme/rules/version-one-names.json",
            detail: { kind: "parser-text", parser: "node", text: "EIO" },
          },
        },
      }),
      selection: createUsingAcme({
        acme: acme.value,
        acmeFolder: acmeFolder.value,
        consoleCalls: consoleCalls.value,
      }),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });

    const catalogues = upgradeRuleSetCataloguesOf(sources);

    expect(catalogues).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/repo/acme/rules/version-one-names.json",
        detail: { kind: "parser-text", parser: "node", text: "EIO" },
      },
    });
  });

  it("refuses at the team's version 1 names when it is malformed", () => {
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{" });
    const roots = everyOk({
      entries: [REPO_ROOT, INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const consoleCalls = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleCalls.outcome === "ok");
    const sources = createSources({
      read,
      selection: createUsingAcme({
        acme: acme.value,
        acmeFolder: acmeFolder.value,
        consoleCalls: consoleCalls.value,
      }),
      repoRoot,
      installRoot,
      list: vi.fn<DirectoryPort["list"]>(),
    });

    const catalogues = upgradeRuleSetCataloguesOf(sources);

    expect(catalogues).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/repo/acme/rules/version-one-names.json",
        detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
      },
    });
  });
});
