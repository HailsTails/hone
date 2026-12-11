import { describe, expect, it, vi } from "vitest";

import { DEFAULT_CONVENTIONS } from "../../../domain/settings/conventions.ts";
import type { SettingsFileFormat } from "../../ports/settings/settings-file-format.ts";
import type { LayersObjectFormPort } from "../../ports/upgrade/layers-object-form.ts";
import { runLayersListUpgrade } from "./layers-list-upgrade.ts";

describe("runLayersListUpgrade", () => {
  it("leaves a file whose layers are not in the object form unchanged", () => {
    const objectForm: LayersObjectFormPort = {
      read: () => ({ kind: "not-object-form" }),
      write: vi.fn<LayersObjectFormPort["write"]>(),
    };
    const settingsFormat: SettingsFileFormat = {
      fileOf: vi.fn<SettingsFileFormat["fileOf"]>(),
      documentOf: vi.fn<SettingsFileFormat["documentOf"]>(),
      textOf: vi.fn<SettingsFileFormat["textOf"]>(),
    };

    const upgraded = runLayersListUpgrade({ document: { version: 2 }, objectForm, settingsFormat });

    expect(upgraded).toEqual({ outcome: "ok", value: { kind: "unchanged" } });
  });

  it("hands the list form to the settings format and passes on its refusal", () => {
    const write = vi.fn<LayersObjectFormPort["write"]>().mockReturnValue({
      version: 2,
      layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
    });
    const objectForm: LayersObjectFormPort = {
      read: () => ({
        kind: "object-form",
        layers: { domain: ["src/domain"] },
        document: { version: 2, layers: { domain: ["src/domain"] } },
      }),
      write,
    };
    const fileOf = vi.fn<SettingsFileFormat["fileOf"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "reserved-rule-set-name", name: "hone" },
    });
    const settingsFormat: SettingsFileFormat = {
      fileOf,
      documentOf: vi.fn<SettingsFileFormat["documentOf"]>(),
      textOf: vi.fn<SettingsFileFormat["textOf"]>(),
    };

    const upgraded = runLayersListUpgrade({ document: {}, objectForm, settingsFormat });

    expect(write).toHaveBeenCalledExactlyOnceWith({
      document: { version: 2, layers: { domain: ["src/domain"] } },
      layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
    });
    expect(fileOf).toHaveBeenCalledExactlyOnceWith({
      document: {
        version: 2,
        layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
      },
    });
    expect(upgraded).toEqual({
      outcome: "failed",
      error: { kind: "reserved-rule-set-name", name: "hone" },
    });
  });

  it("gives the text the settings format writes for the list form", () => {
    const objectForm: LayersObjectFormPort = {
      read: () => ({
        kind: "object-form",
        layers: { domain: ["src/domain"] },
        document: { version: 2, layers: { domain: ["src/domain"] } },
      }),
      write: () => ({ version: 2 }),
    };
    const settingsFormat: SettingsFileFormat = {
      fileOf: () => ({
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
      documentOf: vi.fn<SettingsFileFormat["documentOf"]>(),
      textOf: () => '{ "version": 2 }\n',
    };

    const upgraded = runLayersListUpgrade({ document: {}, objectForm, settingsFormat });

    expect(upgraded).toEqual({
      outcome: "ok",
      value: { kind: "rewritten", text: '{ "version": 2 }\n' },
    });
  });

  it("refuses an object form it cannot read as malformed", () => {
    const objectForm: LayersObjectFormPort = {
      read: () => ({ kind: "malformed", detail: '✖ Unrecognized key: "ports"' }),
      write: vi.fn<LayersObjectFormPort["write"]>(),
    };
    const settingsFormat: SettingsFileFormat = {
      fileOf: vi.fn<SettingsFileFormat["fileOf"]>(),
      documentOf: vi.fn<SettingsFileFormat["documentOf"]>(),
      textOf: vi.fn<SettingsFileFormat["textOf"]>(),
    };

    const upgraded = runLayersListUpgrade({ document: {}, objectForm, settingsFormat });

    expect(upgraded).toEqual({
      outcome: "failed",
      error: { kind: "malformed", detail: '✖ Unrecognized key: "ports"' },
    });
  });
});
