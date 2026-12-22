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
    const settingsFormat = {
      fileOf: vi.fn<SettingsFileFormat["fileOf"]>(),
      mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
    };

    const upgraded = runLayersListUpgrade({
      document: { version: 2 },
      layoutText: '{ "version": 2 }\n',
      objectForm,
      settingsFormat,
    });

    expect(upgraded).toEqual({ outcome: "ok", value: { kind: "unchanged" } });
  });

  it("hands the list form to the settings format and passes on its refusal", () => {
    const write = vi.fn<LayersObjectFormPort["write"]>().mockReturnValue([
      ["version", 2],
      ["layers", [{ name: "domain", role: "domain", folders: ["src/domain"] }]],
    ]);
    const objectForm: LayersObjectFormPort = {
      read: () => ({
        kind: "object-form",
        layers: { domain: ["src/domain"] },
        entries: [
          ["version", 2],
          ["layers", { domain: ["src/domain"] }],
        ],
      }),
      write,
    };
    const fileOf = vi.fn<SettingsFileFormat["fileOf"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "reserved-rule-set-name", name: "hone" },
    });
    const settingsFormat = {
      fileOf,
      mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
    };

    const upgraded = runLayersListUpgrade({
      document: {},
      layoutText: "{}\n",
      objectForm,
      settingsFormat,
    });

    expect(write).toHaveBeenCalledExactlyOnceWith({
      entries: [
        ["version", 2],
        ["layers", { domain: ["src/domain"] }],
      ],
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

  it("writes the list form's document in the layout of the text it was read from", () => {
    const objectForm: LayersObjectFormPort = {
      read: () => ({
        kind: "object-form",
        layers: { domain: ["src/domain"] },
        entries: [
          ["version", 2],
          ["layers", { domain: ["src/domain"] }],
        ],
      }),
      write: () => [
        ["version", 2],
        ["layers", []],
      ],
    };
    const mapDocumentToText = vi
      .fn<SettingsFileFormat["mapDocumentToText"]>()
      .mockReturnValue('{\r\n    "version": 2\r\n}\r\n');
    const settingsFormat = {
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
      mapDocumentToText,
    };

    const upgraded = runLayersListUpgrade({
      document: {},
      layoutText: '{\r\n    "version": 2,\r\n    "layers": {}\r\n}\r\n',
      objectForm,
      settingsFormat,
    });

    expect(mapDocumentToText).toHaveBeenCalledExactlyOnceWith({
      document: { version: 2, layers: [] },
      layoutText: '{\r\n    "version": 2,\r\n    "layers": {}\r\n}\r\n',
    });
    expect(upgraded).toEqual({
      outcome: "ok",
      value: { kind: "rewritten", text: '{\r\n    "version": 2\r\n}\r\n' },
    });
  });

  it("refuses an object form it cannot read as malformed", () => {
    const objectForm: LayersObjectFormPort = {
      read: () => ({
        kind: "malformed",
        fields: [
          {
            kind: "field-refused",
            path: ["layers", "ports"],
            refusal: { kind: "key-not-allowed" },
          },
        ],
      }),
      write: vi.fn<LayersObjectFormPort["write"]>(),
    };
    const settingsFormat = {
      fileOf: vi.fn<SettingsFileFormat["fileOf"]>(),
      mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
    };

    const upgraded = runLayersListUpgrade({
      document: {},
      layoutText: "{}\n",
      objectForm,
      settingsFormat,
    });

    expect(upgraded).toEqual({
      outcome: "failed",
      error: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["layers", "ports"],
            refusal: { kind: "key-not-allowed" },
          },
        ],
      },
    });
  });
});
