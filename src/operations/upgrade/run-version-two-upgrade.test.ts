import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { SettingsFileFormat } from "../../application/ports/settings/settings-file-format.ts";
import type { VersionTwoUpgradePorts } from "../../application/ports/upgrade/version-two-upgrade.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { runVersionTwoUpgrade } from "./run-version-two-upgrade.ts";

describe("runVersionTwoUpgrade", () => {
  it("rewrites the layers of the document it read", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const readLayersObjectForm = vi
      .fn<SettingsFileFormat["readLayersObjectForm"]>()
      .mockReturnValue({ kind: "object-form", layers: { domain: ["src/domain"] } });
    const mapLayersToDocument = vi
      .fn<SettingsFileFormat["mapLayersToDocument"]>()
      .mockReturnValue({ read: "listed" });
    const fileOf = vi.fn<SettingsFileFormat["fileOf"]>().mockReturnValue({
      outcome: "ok",
      value: {
        exclude: [],
        ruleSets: [],
        checks: [],
        checkSettings: [],
        forfeiture: "elsewhere",
        forfeitureOverrides: [],
        reportOutput: "full",
        checkEditions: "pinned",
        eslintConfigLookup: { lookup: "detected" },
        eslintConfigRoots: [],
        eslintProjectionKind: "ts",
        target: undefined,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      },
    });
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: () => ({
        outcome: "ok",
        value: { path: "/repo/team.json", text: "team layout", document: { read: "team" } },
      }),
      fileText: { write: () => ({ outcome: "ok", value: undefined }) },
      settingsFormat: {
        fileOf,
        mapEarlierFormsToDocument: () => ({ document: { read: "listed" }, rewritten: [] }),
        mapSettingsToDocument: vi.fn<SettingsFileFormat["mapSettingsToDocument"]>(),
        mapDocumentToText: () => "listed text",
        readLayersObjectForm,
        mapLayersToDocument,
      },
      moveRuleSetItems: () => ({ outcome: "ok", value: [] }),
    };

    runVersionTwoUpgrade({ ports, repoRoot: repoRoot.value });

    expect(readLayersObjectForm).toHaveBeenCalledExactlyOnceWith({ document: { read: "team" } });
    expect(mapLayersToDocument).toHaveBeenCalledExactlyOnceWith({
      document: { read: "team" },
      layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
    });
    expect(fileOf.mock.calls).toEqual([
      [{ document: { read: "listed" } }],
      [{ document: { read: "team" } }],
    ]);
  });

  it("writes the rewritten layers in the layout of the text it read, at the path it read", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const mapDocumentToText = vi
      .fn<SettingsFileFormat["mapDocumentToText"]>()
      .mockReturnValue("listed text");
    const fileOf = (): ReturnType<SettingsFileFormat["fileOf"]> => ({
      outcome: "ok",
      value: {
        exclude: [],
        ruleSets: [],
        checks: [],
        checkSettings: [],
        forfeiture: "elsewhere",
        forfeitureOverrides: [],
        reportOutput: "full",
        checkEditions: "pinned",
        eslintConfigLookup: { lookup: "detected" },
        eslintConfigRoots: [],
        eslintProjectionKind: "ts",
        target: undefined,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      },
    });
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: () => ({
        outcome: "ok",
        value: { path: "/repo/team.json", text: "team layout", document: { read: "team" } },
      }),
      fileText: { write },
      settingsFormat: {
        fileOf,
        mapEarlierFormsToDocument: () => ({ document: { read: "listed" }, rewritten: [] }),
        mapSettingsToDocument: vi.fn<SettingsFileFormat["mapSettingsToDocument"]>(),
        mapDocumentToText,
        readLayersObjectForm: () => ({ kind: "object-form", layers: {} }),
        mapLayersToDocument: () => ({ read: "listed" }),
      },
      moveRuleSetItems: () => ({ outcome: "ok", value: [] }),
    };

    const upgraded = runVersionTwoUpgrade({ ports, repoRoot: repoRoot.value });

    expect(mapDocumentToText).toHaveBeenCalledExactlyOnceWith({
      document: { read: "listed" },
      layoutText: "team layout",
    });
    expect(write).toHaveBeenCalledExactlyOnceWith({ path: "/repo/team.json", text: "listed text" });
    expect(upgraded).toEqual({
      outcome: "ok",
      value: { rewritten: ["layers"], moved: [], repoRoot: "/repo" },
    });
  });

  it("reads the settings again after the layers, for the rule sets whose items it moves", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const fileOf = vi.fn<SettingsFileFormat["fileOf"]>().mockReturnValue({
      outcome: "ok",
      value: {
        exclude: [],
        ruleSets: [],
        checks: [],
        checkSettings: [],
        forfeiture: "elsewhere",
        forfeitureOverrides: [],
        reportOutput: "full",
        checkEditions: "pinned",
        eslintConfigLookup: { lookup: "detected" },
        eslintConfigRoots: [],
        eslintProjectionKind: "ts",
        target: undefined,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      },
    });
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: vi
        .fn<VersionTwoUpgradePorts["readSettingsFile"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { path: "/repo/first.json", text: "{}", document: { read: "first" } },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: { path: "/repo/second.json", text: "{}", document: { read: "second" } },
        }),
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      settingsFormat: {
        fileOf,
        mapEarlierFormsToDocument: () => ({ document: { read: "first" }, rewritten: [] }),
        mapSettingsToDocument: vi.fn<SettingsFileFormat["mapSettingsToDocument"]>(),
        mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
        readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
          kind: "not-object-form",
        }),
        mapLayersToDocument: vi.fn<SettingsFileFormat["mapLayersToDocument"]>(),
      },
      moveRuleSetItems: () => ({ outcome: "ok", value: [] }),
    };

    runVersionTwoUpgrade({ ports, repoRoot: repoRoot.value });

    expect(fileOf).toHaveBeenCalledExactlyOnceWith({ document: { read: "second" } });
  });

  it("moves the items of the rule sets the settings declare", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    const moved = createAbsoluteRoot("/repo/a.json");
    const acme = createRuleSetName("acme");
    assert(repoRoot.outcome === "ok");
    assert(moved.outcome === "ok");
    assert(acme.outcome === "ok");
    const fileOf = (): ReturnType<SettingsFileFormat["fileOf"]> => ({
      outcome: "ok",
      value: {
        exclude: [],
        ruleSets: [{ name: acme.value, location: { location: "repo-root" } }],
        checks: [],
        checkSettings: [],
        forfeiture: "elsewhere",
        forfeitureOverrides: [],
        reportOutput: "full",
        checkEditions: "pinned",
        eslintConfigLookup: { lookup: "detected" },
        eslintConfigRoots: [],
        eslintProjectionKind: "ts",
        target: undefined,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      },
    });
    const moveRuleSetItems = vi
      .fn<VersionTwoUpgradePorts["moveRuleSetItems"]>()
      .mockReturnValue({ outcome: "ok", value: [{ path: moved.value }] });
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: () => ({
        outcome: "ok",
        value: { path: "/repo/hone.config.json", text: "{}", document: {} },
      }),
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      settingsFormat: {
        fileOf,
        mapEarlierFormsToDocument: () => ({ document: {}, rewritten: [] }),
        mapSettingsToDocument: vi.fn<SettingsFileFormat["mapSettingsToDocument"]>(),
        mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
        readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
          kind: "not-object-form",
        }),
        mapLayersToDocument: vi.fn<SettingsFileFormat["mapLayersToDocument"]>(),
      },
      moveRuleSetItems,
    };

    const upgraded = runVersionTwoUpgrade({ ports, repoRoot: repoRoot.value });

    expect(moveRuleSetItems).toHaveBeenCalledExactlyOnceWith({
      ruleSets: [{ name: "acme", location: { location: "repo-root" } }],
    });
    expect(upgraded).toEqual({
      outcome: "ok",
      value: {
        rewritten: [],
        moved: [{ path: "/repo/a.json" }],
        repoRoot: "/repo",
      },
    });
  });

  it("stops with the load failure when the first read of the settings file fails", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: () => ({
        outcome: "failed",
        error: { kind: "file-unreadable", path: "/repo/first.json", detail: "EACCES" },
      }),
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      settingsFormat: {
        fileOf: vi.fn<SettingsFileFormat["fileOf"]>(),
        mapEarlierFormsToDocument: vi.fn<SettingsFileFormat["mapEarlierFormsToDocument"]>(),
        mapSettingsToDocument: vi.fn<SettingsFileFormat["mapSettingsToDocument"]>(),
        mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
        readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
          kind: "not-object-form",
        }),
        mapLayersToDocument: vi.fn<SettingsFileFormat["mapLayersToDocument"]>(),
      },
      moveRuleSetItems: vi.fn<VersionTwoUpgradePorts["moveRuleSetItems"]>(),
    };

    const upgraded = runVersionTwoUpgrade({ ports, repoRoot: repoRoot.value });

    expect(upgraded).toEqual({
      outcome: "failed",
      error: {
        context: "files",
        failure: { kind: "file-unreadable", path: "/repo/first.json", detail: "EACCES" },
      },
    });
  });

  it("stops with the load failure, moving nothing, when the second read of the settings file fails", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const moveRuleSetItems = vi.fn<VersionTwoUpgradePorts["moveRuleSetItems"]>();
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: vi
        .fn<VersionTwoUpgradePorts["readSettingsFile"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { path: "/repo/first.json", text: "{}", document: {} },
        })
        .mockReturnValueOnce({
          outcome: "failed",
          error: { kind: "file-unreadable", path: "/repo/second.json", detail: "EACCES" },
        }),
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      settingsFormat: {
        fileOf: vi.fn<SettingsFileFormat["fileOf"]>(),
        mapEarlierFormsToDocument: () => ({ document: {}, rewritten: [] }),
        mapSettingsToDocument: vi.fn<SettingsFileFormat["mapSettingsToDocument"]>(),
        mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
        readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
          kind: "not-object-form",
        }),
        mapLayersToDocument: vi.fn<SettingsFileFormat["mapLayersToDocument"]>(),
      },
      moveRuleSetItems,
    };

    const upgraded = runVersionTwoUpgrade({ ports, repoRoot: repoRoot.value });

    expect(moveRuleSetItems).not.toHaveBeenCalled();
    expect(upgraded).toEqual({
      outcome: "failed",
      error: {
        context: "files",
        failure: { kind: "file-unreadable", path: "/repo/second.json", detail: "EACCES" },
      },
    });
  });

  it("stops naming the file the write refused when the rewritten layers cannot be written", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const moveRuleSetItems = vi.fn<VersionTwoUpgradePorts["moveRuleSetItems"]>();
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: () => ({
        outcome: "ok",
        value: { path: "/repo/team.json", text: "{}", document: {} },
      }),
      fileText: {
        write: vi.fn<FileTextPort["write"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unwritable", path: "/repo/refused.json", detail: "EROFS" },
        }),
      },
      settingsFormat: {
        fileOf: (): ReturnType<SettingsFileFormat["fileOf"]> => ({
          outcome: "ok",
          value: {
            exclude: [],
            ruleSets: [],
            checks: [],
            checkSettings: [],
            forfeiture: "elsewhere",
            forfeitureOverrides: [],
            reportOutput: "full",
            checkEditions: "pinned",
            eslintConfigLookup: { lookup: "detected" },
            eslintConfigRoots: [],
            eslintProjectionKind: "ts",
            target: undefined,
            conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
          },
        }),
        mapEarlierFormsToDocument: () => ({ document: {}, rewritten: [] }),
        mapSettingsToDocument: vi.fn<SettingsFileFormat["mapSettingsToDocument"]>(),
        mapDocumentToText: (): string => "{}",
        readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
          kind: "object-form",
          layers: {},
        }),
        mapLayersToDocument: (): unknown => ({}),
      },
      moveRuleSetItems,
    };

    const upgraded = runVersionTwoUpgrade({ ports, repoRoot: repoRoot.value });

    expect(moveRuleSetItems).not.toHaveBeenCalled();
    expect(upgraded).toEqual({
      outcome: "failed",
      error: {
        context: "files",
        failure: { kind: "file-unwritable", path: "/repo/refused.json", detail: "EROFS" },
      },
    });
  });

  it("stops naming the settings file when the rewritten layers are refused", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi.fn<FileTextPort["write"]>();
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: () => ({
        outcome: "ok",
        value: { path: "/repo/team.json", text: "{}", document: {} },
      }),
      fileText: { write },
      settingsFormat: {
        fileOf: (): ReturnType<SettingsFileFormat["fileOf"]> => ({
          outcome: "failed",
          error: {
            kind: "malformed",
            faults: [
              {
                kind: "field-refused",
                path: ["layers"],
                refusal: { kind: "wrong-type", type: "array" },
              },
            ],
          },
        }),
        mapEarlierFormsToDocument: () => ({ document: {}, rewritten: [] }),
        mapSettingsToDocument: vi.fn<SettingsFileFormat["mapSettingsToDocument"]>(),
        mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
        readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
          kind: "object-form",
          layers: {},
        }),
        mapLayersToDocument: (): unknown => ({}),
      },
      moveRuleSetItems: vi.fn<VersionTwoUpgradePorts["moveRuleSetItems"]>(),
    };

    const upgraded = runVersionTwoUpgrade({ ports, repoRoot: repoRoot.value });

    expect(write).not.toHaveBeenCalled();
    expect(upgraded).toEqual({
      outcome: "failed",
      error: {
        context: "files",
        failure: {
          kind: "file-malformed",
          path: "/repo/team.json",
          detail: {
            kind: "settings-file",
            faults: [
              {
                kind: "field-refused",
                path: ["layers"],
                refusal: { kind: "wrong-type", type: "array" },
              },
            ],
          },
        },
      },
    });
  });

  it("stops with the load failure when a rule set's items cannot be moved", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: () => ({
        outcome: "ok",
        value: { path: "/repo/hone.config.json", text: "{}", document: {} },
      }),
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      settingsFormat: {
        fileOf: (): ReturnType<SettingsFileFormat["fileOf"]> => ({
          outcome: "ok",
          value: {
            exclude: [],
            ruleSets: [],
            checks: [],
            checkSettings: [],
            forfeiture: "elsewhere",
            forfeitureOverrides: [],
            reportOutput: "full",
            checkEditions: "pinned",
            eslintConfigLookup: { lookup: "detected" },
            eslintConfigRoots: [],
            eslintProjectionKind: "ts",
            target: undefined,
            conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
          },
        }),
        mapEarlierFormsToDocument: () => ({ document: {}, rewritten: [] }),
        mapSettingsToDocument: vi.fn<SettingsFileFormat["mapSettingsToDocument"]>(),
        mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
        readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
          kind: "not-object-form",
        }),
        mapLayersToDocument: vi.fn<SettingsFileFormat["mapLayersToDocument"]>(),
      },
      moveRuleSetItems: () => ({
        outcome: "failed",
        error: { kind: "file-unwritable", path: "/repo/rules/cases/a.json", detail: "ENOSPC" },
      }),
    };

    const upgraded = runVersionTwoUpgrade({ ports, repoRoot: repoRoot.value });

    expect(upgraded).toEqual({
      outcome: "failed",
      error: {
        context: "files",
        failure: { kind: "file-unwritable", path: "/repo/rules/cases/a.json", detail: "ENOSPC" },
      },
    });
  });
  it.each([
    {
      fault: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["checks"],
            refusal: { kind: "wrong-type", type: "object" },
          },
        ],
      },
      stop: {
        context: "files",
        failure: {
          kind: "file-malformed",
          path: "/repo/second.json",
          detail: {
            kind: "settings-file",
            faults: [
              {
                kind: "field-refused",
                path: ["checks"],
                refusal: { kind: "wrong-type", type: "object" },
              },
            ],
          },
        },
      },
    },
    {
      fault: { kind: "reserved-rule-set-name", name: "hone" },
      stop: { context: "settings", failure: { kind: "reserved-rule-set-name", name: "hone" } },
    },
    {
      fault: { kind: "rule-set-name-collision", name: "acme", other: "Acme" },
      stop: {
        context: "settings",
        failure: { kind: "rule-set-name-collision", name: "acme", other: "Acme" },
      },
    },
    {
      fault: { kind: "layers-object-form" },
      stop: {
        context: "settings",
        failure: {
          kind: "upgrade-needed",
          path: "/repo/second.json",
          outdated: "layers-object-form",
        },
      },
    },
  ] as const)("stops on a settings file refused as $fault.kind", ({ fault, stop }) => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi.fn<FileTextPort["write"]>();
    const moveRuleSetItems = vi.fn<VersionTwoUpgradePorts["moveRuleSetItems"]>();
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: () => ({
        outcome: "ok",
        value: { path: "/repo/second.json", text: "{}\n", document: {} },
      }),
      fileText: { write },
      settingsFormat: {
        fileOf: (): ReturnType<SettingsFileFormat["fileOf"]> => ({
          outcome: "failed",
          error: fault,
        }),
        mapEarlierFormsToDocument: () => ({ document: {}, rewritten: [] }),
        mapSettingsToDocument: vi.fn<SettingsFileFormat["mapSettingsToDocument"]>(),
        mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
        readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
          kind: "not-object-form",
        }),
        mapLayersToDocument: vi.fn<SettingsFileFormat["mapLayersToDocument"]>(),
      },
      moveRuleSetItems,
    };

    const upgraded = runVersionTwoUpgrade({ ports, repoRoot: repoRoot.value });

    expect(write).not.toHaveBeenCalled();
    expect(moveRuleSetItems).not.toHaveBeenCalled();
    expect(upgraded).toEqual({ outcome: "failed", error: stop });
  });
});
