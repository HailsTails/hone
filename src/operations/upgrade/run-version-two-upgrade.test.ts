import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { SettingsFileFormat } from "../../application/ports/settings/settings-file-format.ts";
import type { VersionTwoUpgradePorts } from "../../application/ports/upgrade/version-two-upgrade.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { runVersionTwoUpgrade } from "./run-version-two-upgrade.ts";

describe("runVersionTwoUpgrade", () => {
  it("stops with the load failure when the settings file cannot be read", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: () => ({
        outcome: "failed",
        error: { kind: "file-unreadable", path: "/repo/hone.config.json", detail: "EACCES" },
      }),
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      settingsFormat: {
        fileOf: vi.fn<SettingsFileFormat["fileOf"]>(),
        mapSettingsToDocument: vi.fn<SettingsFileFormat["mapSettingsToDocument"]>(),
        mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
        readLayersObjectForm: vi.fn<SettingsFileFormat["readLayersObjectForm"]>(),
        mapLayersToDocument: vi.fn<SettingsFileFormat["mapLayersToDocument"]>(),
      },
      moveRuleSetItems: vi.fn<VersionTwoUpgradePorts["moveRuleSetItems"]>(),
    };

    const upgraded = runVersionTwoUpgrade({ ports, repoRoot: repoRoot.value });

    expect(upgraded).toEqual({
      outcome: "failed",
      error: {
        stopped: "load-failed",
        failure: { kind: "file-unreadable", path: "/repo/hone.config.json", detail: "EACCES" },
      },
    });
  });

  it("stops naming the settings file when the rewritten layers cannot be written", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const moveRuleSetItems = vi.fn<VersionTwoUpgradePorts["moveRuleSetItems"]>();
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: () => ({
        outcome: "ok",
        value: { path: "/repo/hone.config.json", text: '{ "layers": {} }\n', document: {} },
      }),
      fileText: {
        write: vi.fn<FileTextPort["write"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unwritable", path: "/repo/hone.config.json", detail: "EROFS" },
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
        mapSettingsToDocument: vi.fn<SettingsFileFormat["mapSettingsToDocument"]>(),
        mapDocumentToText: (): string => "{}\n",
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
        stopped: "load-failed",
        failure: { kind: "file-unwritable", path: "/repo/hone.config.json", detail: "EROFS" },
      },
    });
  });

  it.each([
    {
      fault: { kind: "malformed", detail: "checks must be an object" },
      stop: {
        stopped: "load-failed",
        failure: {
          kind: "file-malformed",
          path: "/repo/hone.config.json",
          detail: "checks must be an object",
        },
      },
    },
    {
      fault: { kind: "reserved-rule-set-name", name: "hone" },
      stop: { stopped: "load-failed", failure: { kind: "reserved-rule-set-name", name: "hone" } },
    },
    {
      fault: { kind: "rule-set-name-collision", name: "acme", other: "Acme" },
      stop: {
        stopped: "load-failed",
        failure: { kind: "rule-set-name-collision", name: "acme", other: "Acme" },
      },
    },
    {
      fault: { kind: "layers-object-form" },
      stop: {
        stopped: "upgrade-needed",
        failure: {
          kind: "upgrade-needed",
          path: "/repo/hone.config.json",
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
        value: { path: "/repo/hone.config.json", text: "{}\n", document: {} },
      }),
      fileText: { write },
      settingsFormat: {
        fileOf: (): ReturnType<SettingsFileFormat["fileOf"]> => ({
          outcome: "failed",
          error: fault,
        }),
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

  it("stops with the load failure when a rule set's items cannot be moved", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: () => ({
        outcome: "ok",
        value: { path: "/repo/hone.config.json", text: "{}\n", document: {} },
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
        stopped: "load-failed",
        failure: { kind: "file-unwritable", path: "/repo/rules/cases/a.json", detail: "ENOSPC" },
      },
    });
  });

  it("writes the rewritten layers to the settings file", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: () => ({
        outcome: "ok",
        value: { path: "/repo/hone.config.json", text: '{ "layers": {} }\n', document: {} },
      }),
      fileText: { write },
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
        mapSettingsToDocument: vi.fn<SettingsFileFormat["mapSettingsToDocument"]>(),
        mapDocumentToText: (): string => "{}\n",
        readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
          kind: "object-form",
          layers: {},
        }),
        mapLayersToDocument: (): unknown => ({}),
      },
      moveRuleSetItems: () => ({ outcome: "ok", value: [] }),
    };

    const upgraded = runVersionTwoUpgrade({ ports, repoRoot: repoRoot.value });

    expect(write).toHaveBeenCalledExactlyOnceWith({ path: "/repo/hone.config.json", text: "{}\n" });
    expect(upgraded).toEqual({
      outcome: "ok",
      value: { layers: { kind: "rewritten", text: "{}\n" }, moved: [], repoRoot: "/repo" },
    });
  });

  it("moves the items of the rule sets the settings declare", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    const moved = createAbsoluteRoot("/repo/rules/cases/a.json");
    const acme = createRuleSetName("acme");
    assert(repoRoot.outcome === "ok");
    assert(moved.outcome === "ok");
    assert(acme.outcome === "ok");
    const moveRuleSetItems = vi
      .fn<VersionTwoUpgradePorts["moveRuleSetItems"]>()
      .mockReturnValue({ outcome: "ok", value: [{ path: moved.value }] });
    const ports: VersionTwoUpgradePorts = {
      readSettingsFile: () => ({
        outcome: "ok",
        value: { path: "/repo/hone.config.json", text: "{}\n", document: {} },
      }),
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      settingsFormat: {
        fileOf: (): ReturnType<SettingsFileFormat["fileOf"]> => ({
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
        }),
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
        layers: { kind: "unchanged" },
        moved: [{ path: "/repo/rules/cases/a.json" }],
        repoRoot: "/repo",
      },
    });
  });
});
