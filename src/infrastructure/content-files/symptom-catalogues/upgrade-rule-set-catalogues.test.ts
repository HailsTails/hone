import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/selection/selection-file.ts";
import { createPathPort } from "../../node/path-port.ts";
import { upgradeRuleSetCataloguesOf } from "./upgrade-rule-set-catalogues.ts";

const NAMES_PATH = "/repo/acme/rules/version-one-names.json";

const ACME_FOLDER = "acme";

const REPO_ROOT = "/repo";

const INSTALL_ROOT = "/install";

const createSelection = (acmeFolder: RepoPath): ConsumerSelectionFile => ({
  version: 1,
  ruleSets: [[ruleSetNameOf("acme"), { location: "folder", path: acmeFolder }]],
  clauses: [],
  exclude: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "required",
  reportOutput: "full",
  assessment: { forfeiture: "this-run" },
  clauseSettings: [],
  checkEditions: "pinned",
});

const createUsingAcme = (acmeFolder: RepoPath): ConsumerSelectionFile => ({
  ...createSelection(acmeFolder),
  clauses: [
    [
      {
        ruleSet: { name: ruleSetNameOf("acme") },
        discipline: disciplineIdOf("ACME-1"),
        clause: clauseIdOf("console-calls"),
      },
      { state: "run", mechanism: "eslint" },
    ],
  ],
});

const createSources = (request: {
  readonly fileText: FileTextPort;
  readonly selection: ConsumerSelectionFile;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}) => ({
  ...request,
  directory: {
    list: vi.fn<DirectoryPort["list"]>().mockReturnValue({ outcome: "ok", value: [] }),
    create: vi.fn<DirectoryPort["create"]>(),
  },
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
  toolRecordKinds: [],
});

describe("upgradeRuleSetCataloguesOf", () => {
  it("reads no catalogue when the selection uses no team rule set", () => {
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>(),
      read: vi.fn<FileTextPort["read"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const roots = everyOk({
      entries: [REPO_ROOT, INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");
    const sources = createSources({
      fileText,
      selection: createSelection(acmeFolder.value),
      repoRoot,
      installRoot,
    });

    const catalogues = upgradeRuleSetCataloguesOf(sources);

    expect(catalogues).toEqual({ outcome: "ok", value: [] });
    expect(fileText.read).not.toHaveBeenCalled();
  });

  it("refuses at the team's version 1 names when it is malformed", () => {
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{" }),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const roots = everyOk({
      entries: [REPO_ROOT, INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const acmeFolder = createRepoPath(ACME_FOLDER);
    assert(acmeFolder.outcome === "ok");
    const sources = createSources({
      fileText,
      selection: createUsingAcme(acmeFolder.value),
      repoRoot,
      installRoot,
    });

    const catalogues = upgradeRuleSetCataloguesOf(sources);

    expect(catalogues).toMatchObject({
      outcome: "failed",
      error: { kind: "file-malformed", path: NAMES_PATH },
    });
  });
});
