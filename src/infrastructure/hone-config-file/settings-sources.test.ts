import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import { checkNamesOf } from "../../domain/language-layer/check-address-text.ts";
import type { RecordKind } from "../../domain/language-layer/symptom-catalogue.ts";
import { absoluteRootOf } from "../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import { ruleSetNameOf } from "../../domain/rule-set/rule-set-name-of.ts";
import type { DeclaredRuleSet } from "../../domain/settings/settings-file.ts";
import { createPathPort } from "../node/path-port.ts";
import { createCheckPieceSource, createSettingsSources } from "./settings-sources.ts";

describe("createCheckPieceSource", () => {
  it("uses the installed runner with the team's named piece and resolves its forms", () => {
    const names = checkNamesOf({ text: "loop-keyword#loop-statement" });
    assert(names !== undefined);
    const source = createCheckPieceSource({
      installRoot: absoluteRootOf("/install"),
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
      ruleSetRoot: absoluteRootOf("/repo/tools/hone-rules"),
      mechanism: "walker",
    });

    expect(piece).toEqual({
      outcome: "ok",
      value: {
        anchor: { kind: "file" },
        declarations: {},
        editions: { declared: ["1"], default: "1", latest: "1" },
        exceptions: "allowed",
        forms: { for: "loop-keyword#loop-statement" },
        pieceRoot: "/repo/tools/hone-rules/engines/walker/loop-keyword/loop-statement",
        settings: { module: "check.ts" },
      },
    });
  });

  it("reports the unavailable installed runner before reading the piece", () => {
    const names = checkNamesOf({ text: "loop-keyword#loop-statement" });
    assert(names !== undefined);
    const read = vi.fn<FileTextPort["read"]>();
    const source = createCheckPieceSource({
      installRoot: absoluteRootOf("/install"),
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
      ruleSetRoot: absoluteRootOf("/repo/tools/hone-rules"),
      mechanism: "walker",
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: { kind: "runner-missing", mechanism: "walker" },
    });
    expect(read).not.toHaveBeenCalled();
  });
});

describe("createSettingsSources", () => {
  it("reads hone.config.json at the repository root as a document, naming its path", () => {
    const sources = createSettingsSources({
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      repoRoot: absoluteRootOf("/repo"),
      installRoot: absoluteRootOf("/install"),
      moduleExtension: ".ts",
      toolRecordKinds: [],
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

    const document = sources.settingsFile({});

    expect(document).toEqual({
      outcome: "ok",
      value: { path: "/repo/hone.config.json", document: { version: 2, ruleSets: {}, checks: {} } },
    });
  });

  it("names the repository when it has no hone.config.json", () => {
    const sources = createSettingsSources({
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      repoRoot: absoluteRootOf("/repo"),
      installRoot: absoluteRootOf("/install"),
      moduleExtension: ".ts",
      toolRecordKinds: [],
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("absent"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const document = sources.settingsFile({});

    expect(document).toEqual({
      outcome: "failed",
      error: { kind: "selection-absent", repo: "/repo" },
    });
  });

  it("names the file when hone.config.json is not JSON", () => {
    const sources = createSettingsSources({
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      repoRoot: absoluteRootOf("/repo"),
      installRoot: absoluteRootOf("/install"),
      moduleExtension: ".ts",
      toolRecordKinds: [],
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: "{ version" }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const document = sources.settingsFile({});

    expect(document).toEqual({
      outcome: "failed",
      error: { kind: "file-malformed", path: "/repo/hone.config.json", detail: expect.any(String) },
    });
  });

  it("finds Hone's own rule set at the install root and a declared one under the repository", () => {
    const sources = createSettingsSources({
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      repoRoot: absoluteRootOf("/repo"),
      installRoot: absoluteRootOf("/install"),
      moduleExtension: ".ts",
      toolRecordKinds: [],
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });
    const ruleSets: readonly DeclaredRuleSet[] = [
      {
        name: ruleSetNameOf("team"),
        location: { location: "folder", path: repoPathOf("tools/hone-rules") },
      },
    ];

    const hone = sources.ruleSetRoot({ ruleSet: "hone", ruleSets });
    const team = sources.ruleSetRoot({ ruleSet: { name: ruleSetNameOf("team") }, ruleSets });

    expect({ hone, team }).toEqual({
      hone: { outcome: "ok", value: "/install" },
      team: { outcome: "ok", value: "/repo/tools/hone-rules" },
    });
  });

  it("holds no symptom catalogue where a rule set has none", () => {
    const sources = createSettingsSources({
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      repoRoot: absoluteRootOf("/repo"),
      installRoot: absoluteRootOf("/install"),
      moduleExtension: ".ts",
      toolRecordKinds: [],
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const catalogue = sources.catalogue({
      ruleSetRoot: absoluteRootOf("/install"),
      ruleSet: "hone",
    });

    expect(catalogue).toEqual({ outcome: "ok", value: { held: "none" } });
  });

  it("gives Hone's record kinds to a team's catalogue", () => {
    const toolRecordKinds: readonly RecordKind[] = [
      { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "none-yet" },
      {
        name: "authorised-location",
        title: "Authorised location",
        phrase: "an authorised location",
        todaysFormat: "none-yet",
      },
    ];
    const sources = createSettingsSources({
      directory: {
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({
            outcome: "ok",
            value: [{ name: "principles", kind: "directory" }],
          })
          .mockReturnValueOnce({
            outcome: "ok",
            value: [{ name: "tests-are-ours.md", kind: "file" }],
          }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      repoRoot: absoluteRootOf("/repo"),
      installRoot: absoluteRootOf("/install"),
      moduleExtension: ".ts",
      toolRecordKinds,
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: "# Tests are ours\n\n```json\n{}\n```\n" }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const catalogue = sources.catalogue({
      ruleSetRoot: absoluteRootOf("/repo/tools/hone-rules"),
      ruleSet: { name: ruleSetNameOf("team") },
    });

    expect(catalogue).toEqual({
      outcome: "ok",
      value: {
        held: "catalogue",
        catalogue: {
          cases: [],
          checks: [],
          clauses: [],
          namedBans: [],
          principles: [{ name: "tests-are-ours", title: "Tests are ours" }],
          recipes: [],
          recordKinds: toolRecordKinds,
          rules: [],
          symptoms: [],
        },
      },
    });
  });

  it("gives Hone's own catalogue no record kinds but its own", () => {
    const sources = createSettingsSources({
      directory: {
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({
            outcome: "ok",
            value: [{ name: "principles", kind: "directory" }],
          })
          .mockReturnValueOnce({
            outcome: "ok",
            value: [{ name: "tests-are-ours.md", kind: "file" }],
          }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      repoRoot: absoluteRootOf("/repo"),
      installRoot: absoluteRootOf("/install"),
      moduleExtension: ".ts",
      toolRecordKinds: [
        { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "none-yet" },
        {
          name: "authorised-location",
          title: "Authorised location",
          phrase: "an authorised location",
          todaysFormat: "none-yet",
        },
      ],
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: "# Tests are ours\n\n```json\n{}\n```\n" }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const catalogue = sources.catalogue({
      ruleSetRoot: absoluteRootOf("/install"),
      ruleSet: "hone",
    });

    expect(catalogue).toEqual({
      outcome: "failed",
      error: { kind: "file-malformed", path: "/install/rules", detail: expect.any(String) },
    });
  });

  it("reports an unreadable named catalogue at the declared rule-set root", () => {
    const sources = createSettingsSources({
      directory: {
        list: vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
          outcome: "failed",
          error: {
            kind: "directory-unreadable",
            path: absoluteRootOf("/repo/tools/hone-rules/rules"),
            detail: "EACCES",
          },
        }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      repoRoot: absoluteRootOf("/repo"),
      installRoot: absoluteRootOf("/install"),
      moduleExtension: ".ts",
      toolRecordKinds: [],
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const catalogue = sources.catalogue({
      ruleSetRoot: absoluteRootOf("/repo/tools/hone-rules"),
      ruleSet: { name: ruleSetNameOf("team") },
    });

    expect(catalogue).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/repo/tools/hone-rules/rules", detail: "EACCES" },
    });
  });
});
