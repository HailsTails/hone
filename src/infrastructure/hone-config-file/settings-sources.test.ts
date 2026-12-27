import { assert, describe, expect, it, vi } from "vitest";

import type {
  CatalogueAdditions,
  ReadCatalogueAdditions,
} from "../../application/ports/catalogue-additions.ts";
import type { DirectoryPort } from "../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { CatalogueReadFailure } from "../../domain/language-layer/catalogue-failure.ts";
import { mapTextToCheckNames } from "../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../domain/repository/absolute-paths.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { DeclaredRuleSet } from "../../domain/settings/settings-file.ts";
import { createPathPort } from "../node/path-port.ts";
import {
  createCheckPieceSource,
  createSettingsSources,
  createSettingsSourcesFactory,
  readSettingsFileText,
} from "./settings-sources.ts";

const REPO_ROOT = "/repo";

const INSTALL_ROOT = "/install";

const RULE_SET_ROOT = "/repo/tools/hone-rules";

const NO_ADDITIONS: CatalogueAdditions = {
  formatsOfToday: {},
  namedChecks: [],
  reviewOnlyChecks: [],
  findFormRepeats: () => [],
  findFaults: vi.fn<CatalogueAdditions["findFaults"]>().mockReturnValue([]),
};

const readNoAdditions = vi
  .fn<ReadCatalogueAdditions>()
  .mockReturnValue({ outcome: "ok", value: NO_ADDITIONS });

const createRecordKindSources = (request: {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}) =>
  createSettingsSources({
    directory: {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: [{ name: "record-kinds", kind: "directory" }],
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "authorised-location.json", kind: "file" },
            { name: "authorised-location.md", kind: "file" },
            { name: "debt.json", kind: "file" },
            { name: "debt.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    },
    repoRoot: request.repoRoot,
    installRoot: request.installRoot,
    moduleExtension: ".ts",
    toolRecordKinds: [
      {
        name: "deviation",
        title: "Deviation",
        phrase: "a deviation",
        todaysFormat: "none-yet",
      },
    ],
    readAdditions: readNoAdditions,
    fileText: {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: "# Authorised location\n" })
        .mockReturnValueOnce({ outcome: "ok", value: '{ "phrase": "an authorised location" }\n' })
        .mockReturnValueOnce({ outcome: "ok", value: "# Debt\n" })
        .mockReturnValueOnce({ outcome: "ok", value: '{ "phrase": "debt" }\n' }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
      write: vi.fn<FileTextPort["write"]>(),
    },
    path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
  });

describe("createCheckPieceSource", () => {
  it("uses the installed runner with the team's named piece and resolves its forms", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(RULE_SET_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const names = mapTextToCheckNames({ text: "loop-keyword#loop-statement" });
    assert(names !== undefined);
    const source = createCheckPieceSource({
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
          outcome: "ok",
          value:
            '{ "version": 2, "anchor": { "kind": "file" }, "settings": { "module": "check.ts" }, "forms": { "for": { "symptom": "loop-keyword", "check": "loop-statement" } } }',
        }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const piece = source({
      names,
      ruleSetRoot: ruleSetRoot.value,
      engine: "walker",
    });

    expect(piece).toEqual({
      outcome: "ok",
      value: {
        anchor: { kind: "file" },
        declarations: {},
        editions: { declared: ["1"], default: "1", latest: "1" },
        exceptions: "allowed",
        forms: { for: "loop-keyword#loop-statement" },
        conventions: [],
        pieceRoot: "/repo/tools/hone-rules/engines/walker/loop-keyword/loop-statement",
        settings: { module: "check.ts" },
      },
    });
  });

  it("marks a piece that reuses a rule Oxlint reads types for", () => {
    const roots = { installRoot: INSTALL_ROOT, ruleSetRoot: RULE_SET_ROOT };
    assert(areAbsolutePaths(roots));
    const { installRoot, ruleSetRoot } = roots;
    const names = mapTextToCheckNames({ text: "unhandled-promise#floating-promise" });
    assert(names !== undefined);
    const source = createCheckPieceSource({
      installRoot,
      moduleExtension: ".ts",
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
          outcome: "ok",
          value:
            '{ "version": 2, "anchor": { "kind": "file" }, "settings": { "rule": "typescript/no-floating-promises" } }',
        }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const piece = source({ names, ruleSetRoot, engine: "oxlint" });

    expect(piece).toEqual({
      outcome: "ok",
      value: {
        anchor: { kind: "file" },
        declarations: {},
        editions: { declared: ["1"], default: "1", latest: "1" },
        exceptions: "allowed",
        forms: {},
        conventions: [],
        pieceRoot: "/repo/tools/hone-rules/engines/oxlint/unhandled-promise/floating-promise",
        settings: { rule: "typescript/no-floating-promises" },
        typeNeed: "needs-types",
      },
    });
  });

  it("reports the unavailable installed runner before reading the piece", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(RULE_SET_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const names = mapTextToCheckNames({ text: "loop-keyword#loop-statement" });
    assert(names !== undefined);
    const read = vi.fn<FileTextPort["read"]>();
    const source = createCheckPieceSource({
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      fileText: {
        read,
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("absent"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const piece = source({
      names,
      ruleSetRoot: ruleSetRoot.value,
      engine: "walker",
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: { kind: "engine-missing", engine: "walker" },
    });
    expect(read).not.toHaveBeenCalled();
  });
});

describe("createSettingsSources", () => {
  it("reads hone.config.json at the repository root as a document, naming its path", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const sources = createSettingsSources({
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      toolRecordKinds: [],
      readAdditions: readNoAdditions,
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
          outcome: "ok",
          value: '{ "version": 2, "ruleSets": {}, "checks": {} }',
        }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const document = sources.settingsFile();

    expect(document).toEqual({
      outcome: "ok",
      value: { path: "/repo/hone.config.json", document: { version: 2, ruleSets: {}, checks: {} } },
    });
  });

  it("names the repository when it has no hone.config.json", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const sources = createSettingsSources({
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      toolRecordKinds: [],
      readAdditions: readNoAdditions,
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("absent"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const document = sources.settingsFile();

    expect(document).toEqual({
      outcome: "failed",
      error: { kind: "config-absent", repo: "/repo" },
    });
  });

  it("names the file when hone.config.json is not JSON", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const sources = createSettingsSources({
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      toolRecordKinds: [],
      readAdditions: readNoAdditions,
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: "{ version" }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const document = sources.settingsFile();

    expect(document).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/repo/hone.config.json",
        detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
      },
    });
  });

  it("finds Hone's own rule set at the install root and a declared one under the repository", () => {
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const sources = createSettingsSources({
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      toolRecordKinds: [],
      readAdditions: readNoAdditions,
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });
    const teamFolder = createRepoPath("tools/hone-rules");
    assert(teamFolder.outcome === "ok");
    const ruleSets: readonly DeclaredRuleSet[] = [
      { name: teamRuleSet.value, location: { location: "folder", path: teamFolder.value } },
    ];

    const hone = sources.ruleSetRoot({ ruleSet: "hone", ruleSets });
    const team = sources.ruleSetRoot({ ruleSet: { name: teamRuleSet.value }, ruleSets });

    expect({ hone, team }).toEqual({
      hone: { outcome: "ok", value: "/install" },
      team: { outcome: "ok", value: "/repo/tools/hone-rules" },
    });
  });

  it("holds no symptom catalogue where a rule set has none", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const sources = createSettingsSources({
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      toolRecordKinds: [],
      readAdditions: readNoAdditions,
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const catalogue = sources.catalogue({
      ruleSetRoot: installRoot.value,
      ruleSet: "hone",
    });

    expect(catalogue).toEqual({ outcome: "ok", value: { held: "none" } });
  });

  it("gives Hone's record kinds only to a team's catalogue, read at /install", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const sources = createRecordKindSources({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });

    const catalogue = sources.catalogue({ ruleSetRoot: installRoot.value, ruleSet: "hone" });

    expect(catalogue).toEqual({
      outcome: "ok",
      value: {
        held: "catalogue",
        catalogue: {
          cases: [],
          checks: [],
          reviewOnlyChecks: [],
          namedBans: [],
          principles: [],
          recipes: [],
          recordKinds: [
            {
              name: "authorised-location",
              title: "Authorised location",
              phrase: "an authorised location",
              todaysFormat: "none-yet",
            },
            { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "none-yet" },
          ],
          rules: [],
          symptoms: [],
        },
      },
    });
  });

  it("gives Hone's record kinds only to a team's catalogue, read at /repo/tools/hone-rules", () => {
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(RULE_SET_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const sources = createRecordKindSources({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });

    const catalogue = sources.catalogue({
      ruleSetRoot: ruleSetRoot.value,
      ruleSet: { name: teamRuleSet.value },
    });

    expect(catalogue).toEqual({
      outcome: "ok",
      value: {
        held: "catalogue",
        catalogue: {
          cases: [],
          checks: [],
          reviewOnlyChecks: [],
          namedBans: [],
          principles: [],
          recipes: [],
          recordKinds: [
            {
              name: "deviation",
              title: "Deviation",
              phrase: "a deviation",
              todaysFormat: "none-yet",
            },
            {
              name: "authorised-location",
              title: "Authorised location",
              phrase: "an authorised location",
              todaysFormat: "none-yet",
            },
            { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "none-yet" },
          ],
          rules: [],
          symptoms: [],
        },
      },
    });
  });

  it("reports an unreadable named catalogue at the declared rule-set root", () => {
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const rulesFolder = createAbsoluteRoot("/repo/tools/hone-rules/rules");
    assert(rulesFolder.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(RULE_SET_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const sources = createSettingsSources({
      directory: {
        list: vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
          outcome: "failed",
          error: {
            kind: "directory-unreadable",
            path: rulesFolder.value,
            detail: "EACCES",
          },
        }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      toolRecordKinds: [],
      readAdditions: readNoAdditions,
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const catalogue = sources.catalogue({
      ruleSetRoot: ruleSetRoot.value,
      ruleSet: { name: teamRuleSet.value },
    });

    expect(catalogue).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/repo/tools/hone-rules/rules", detail: "EACCES" },
    });
  });
});

describe("createSettingsSourcesFactory", () => {
  it("reads each catalogue with the additions it was given", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const failure: CatalogueReadFailure = {
      kind: "file-unreadable",
      path: "/install/additions.json",
      detail: "EACCES",
    };
    const createSources = createSettingsSourcesFactory({
      readAdditions: vi
        .fn<ReadCatalogueAdditions>()
        .mockReturnValueOnce({ outcome: "failed", error: failure }),
    });

    const catalogue = createSources({
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      toolRecordKinds: [],
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    }).catalogue({ ruleSetRoot: installRoot.value, ruleSet: "hone" });

    expect(catalogue).toEqual({ outcome: "failed", error: failure });
  });
});

describe("readSettingsFileText", () => {
  it("hands on hone.config.json's own text beside its path and document", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileText = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value: '{\r\n\t"version": 2\r\n}\r\n',
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

    const read = readSettingsFileText({ fileText, path, repoRoot: repoRoot.value });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        path: "/repo/hone.config.json",
        text: '{\r\n\t"version": 2\r\n}\r\n',
        document: { version: 2 },
      },
    });
  });

  it("names the file it could not read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileText = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/hone.config.json", detail: "EACCES" },
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

    const read = readSettingsFileText({ fileText, path, repoRoot: repoRoot.value });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/repo/hone.config.json", detail: "EACCES" },
    });
  });
});
