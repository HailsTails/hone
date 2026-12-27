import { describe, expect, it, vi } from "vitest";

import { DEFAULT_CONVENTIONS } from "../../../domain/settings/conventions.ts";
import type {
  EarlierFormsRewrite,
  SettingsFileFormat,
} from "../../ports/settings/settings-file-format.ts";
import { runSettingsFormUpgrade } from "./settings-form-upgrade.ts";

describe("runSettingsFormUpgrade", () => {
  it("leaves a file with no setting in an earlier form unchanged", () => {
    const mapLayersToDocument = vi.fn<SettingsFileFormat["mapLayersToDocument"]>();
    const settingsFormat = {
      fileOf: vi.fn<SettingsFileFormat["fileOf"]>(),
      mapEarlierFormsToDocument: () => ({ document: { version: 2 }, rewritten: [] }),
      mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
      readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
        kind: "not-object-form",
      }),
      mapLayersToDocument,
    };

    const upgraded = runSettingsFormUpgrade({
      document: { version: 2 },
      layoutText: '{ "version": 2 }\n',
      settingsFormat,
    });

    expect(mapLayersToDocument).not.toHaveBeenCalled();
    expect(upgraded).toEqual({ outcome: "ok", value: { kind: "unchanged" } });
  });

  it("hands the list form to the settings format and passes on its refusal", () => {
    const mapLayersToDocument = vi
      .fn<SettingsFileFormat["mapLayersToDocument"]>()
      .mockReturnValue({ version: 2, layers: [] });
    const fileOf = vi.fn<SettingsFileFormat["fileOf"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "reserved-rule-set-name", name: "hone" },
    });
    const settingsFormat = {
      fileOf,
      mapEarlierFormsToDocument: () => ({ document: { version: 2, layers: [] }, rewritten: [] }),
      mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
      readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
        kind: "object-form",
        layers: { domain: ["src/domain"] },
      }),
      mapLayersToDocument,
    };

    const upgraded = runSettingsFormUpgrade({
      document: { version: 2, layers: { domain: ["src/domain"] } },
      layoutText: "{}\n",
      settingsFormat,
    });

    expect(mapLayersToDocument).toHaveBeenCalledExactlyOnceWith({
      document: { version: 2, layers: { domain: ["src/domain"] } },
      layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
    });
    expect(fileOf).toHaveBeenCalledExactlyOnceWith({ document: { version: 2, layers: [] } });
    expect(upgraded).toEqual({
      outcome: "failed",
      error: { kind: "reserved-rule-set-name", name: "hone" },
    });
  });

  it("writes the list form's document in the layout of the text it was read from", () => {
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
      mapEarlierFormsToDocument: () => ({ document: { version: 2 }, rewritten: [] }),
      mapDocumentToText,
      readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
        kind: "object-form",
        layers: {},
      }),
      mapLayersToDocument: (): unknown => ({ version: 2 }),
    };

    const upgraded = runSettingsFormUpgrade({
      document: { version: 2, layers: {} },
      layoutText: '{\r\n    "version": 2,\r\n    "layers": {}\r\n}\r\n',
      settingsFormat,
    });

    expect(mapDocumentToText).toHaveBeenCalledExactlyOnceWith({
      document: { version: 2 },
      layoutText: '{\r\n    "version": 2,\r\n    "layers": {}\r\n}\r\n',
    });
    expect(upgraded).toEqual({
      outcome: "ok",
      value: { kind: "rewritten", settings: ["layers"], text: '{\r\n    "version": 2\r\n}\r\n' },
    });
  });

  it("writes the document whose earlier forms were rewritten, once the document before it is read", () => {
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
    const mapDocumentToText = vi
      .fn<SettingsFileFormat["mapDocumentToText"]>()
      .mockReturnValue("entry text");
    const settingsFormat = {
      fileOf,
      mapDocumentToText,
      readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
        kind: "not-object-form",
      }),
      mapLayersToDocument: vi.fn<SettingsFileFormat["mapLayersToDocument"]>(),
      mapEarlierFormsToDocument: (): EarlierFormsRewrite => ({
        document: { testFiles: "as entries" },
        rewritten: ["testFiles"],
      }),
    };

    const upgraded = runSettingsFormUpgrade({
      document: { testFiles: "as an object" },
      layoutText: "object text",
      settingsFormat,
    });

    expect(fileOf).toHaveBeenCalledExactlyOnceWith({ document: { testFiles: "as an object" } });
    expect(mapDocumentToText).toHaveBeenCalledExactlyOnceWith({
      document: { testFiles: "as entries" },
      layoutText: "object text",
    });
    expect(upgraded).toEqual({
      outcome: "ok",
      value: { kind: "rewritten", settings: ["testFiles"], text: "entry text" },
    });
  });

  it("rewrites the earlier forms of the document whose layers it listed", () => {
    const mapEarlierFormsToDocument = vi
      .fn<SettingsFileFormat["mapEarlierFormsToDocument"]>()
      .mockReturnValue({ document: { read: "entries" }, rewritten: ["testFiles"] });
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
      mapDocumentToText: () => "both rewritten",
      readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
        kind: "object-form",
        layers: {},
      }),
      mapLayersToDocument: (): unknown => ({ read: "listed" }),
      mapEarlierFormsToDocument,
    };

    const upgraded = runSettingsFormUpgrade({ document: {}, layoutText: "", settingsFormat });

    expect(mapEarlierFormsToDocument).toHaveBeenCalledExactlyOnceWith({
      document: { read: "listed" },
    });
    expect(upgraded).toEqual({
      outcome: "ok",
      value: { kind: "rewritten", settings: ["layers", "testFiles"], text: "both rewritten" },
    });
  });

  it("refuses an object form it cannot read as malformed", () => {
    const settingsFormat = {
      fileOf: vi.fn<SettingsFileFormat["fileOf"]>(),
      mapEarlierFormsToDocument: vi.fn<SettingsFileFormat["mapEarlierFormsToDocument"]>(),
      mapDocumentToText: vi.fn<SettingsFileFormat["mapDocumentToText"]>(),
      readLayersObjectForm: (): ReturnType<SettingsFileFormat["readLayersObjectForm"]> => ({
        kind: "malformed",
        fields: [
          {
            kind: "field-refused",
            path: ["layers", "ports"],
            refusal: { kind: "key-not-allowed" },
          },
        ],
      }),
      mapLayersToDocument: vi.fn<SettingsFileFormat["mapLayersToDocument"]>(),
    };

    const upgraded = runSettingsFormUpgrade({ document: {}, layoutText: "{}\n", settingsFormat });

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
