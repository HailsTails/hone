import { afterEach, describe, expect, it, vi } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import type { SelectedOxlintRule } from "../selected-rule.ts";
import {
  type ConfiguredOxlintResult,
  mapPrintedTextToConfig,
  readEffectiveChecks,
  runConfiguredOxlint,
} from "./configured-oxlint.ts";
import * as measurement from "./measurement-configuration.ts";
import * as command from "./oxlint-command.ts";

afterEach(() => vi.restoreAllMocks());

const INCLUDED_CONFIGURATION =
  '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
const ONE_CLEAN_FILE = '{"diagnostics":[],"number_of_files":1,"number_of_rules":1}';
const LAUNCH_FAILURE = {
  outcome: "failed",
  error: {
    kind: "tool-failed",
    detail: { kind: "oxlint-silent-exit", status: 2 },
  },
} as const;

type OverridingRow = {
  readonly name: string;
  readonly projected: string;
  readonly active: string;
  readonly plugin: readonly SelectedOxlintRule[];
  readonly expected: ConfiguredOxlintResult;
};

describe("runConfiguredOxlint", () => {
  it("splits a Windows batch when quoting takes it over the target", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const effective =
      '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
    const clean = '{"diagnostics":[],"number_of_files":1,"number_of_rules":1}';
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("win32");
    vi.spyOn(command, "measureWindowsOxlintPrefix")
      .mockReturnValueOnce(29_984)
      .mockReturnValueOnce(29_985)
      .mockReturnValueOnce(29_986);
    const run = vi
      .spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: "a b.ts" })
      .mockReturnValueOnce({ outcome: "ok", value: clean })
      .mockReturnValueOnce({ outcome: "ok", value: "ab.ts" })
      .mockReturnValueOnce({ outcome: "ok", value: clean });

    const observed = runConfiguredOxlint({
      folder,
      repoRoot: folder,
      cli: "oxlint",
      config: "adopted.json",
      projection: "projected.json",
      disableConfiguration: "disable-inspection.json",
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: [
        { fileName: "a b.ts", source: "" },
        { fileName: "ab.ts", source: "" },
      ],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { state: "included", linted: ["a b.ts", "ab.ts"], sites: [], disables: [] },
    });
    expect(run).toHaveBeenCalledTimes(6);
  });

  it("starts a new POSIX listing and lint launch once the measured file arguments pass 256 KiB", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const effective =
      '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
    const firstBatchClean = '{"diagnostics":[],"number_of_files":2,"number_of_rules":1}';
    const secondBatchClean = '{"diagnostics":[],"number_of_files":1,"number_of_rules":1}';
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    const measure = vi.spyOn(command, "measurePosixOxlintArgument").mockReturnValue(100_000);
    const run = vi
      .spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: "a.ts\nb.ts\n" })
      .mockReturnValueOnce({ outcome: "ok", value: firstBatchClean })
      .mockReturnValueOnce({ outcome: "ok", value: "c.ts\n" })
      .mockReturnValueOnce({ outcome: "ok", value: secondBatchClean });

    const observed = runConfiguredOxlint({
      folder,
      repoRoot: folder,
      cli: "oxlint",
      config: "adopted.json",
      projection: "projected.json",
      disableConfiguration: "disable-inspection.json",
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: [
        { fileName: "a.ts", source: "" },
        { fileName: "b.ts", source: "" },
        { fileName: "c.ts", source: "" },
      ],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { state: "included", linted: ["a.ts", "b.ts", "c.ts"], sites: [], disables: [] },
    });
    expect(run).toHaveBeenCalledTimes(6);
    expect(measure.mock.calls).toEqual([["a.ts"], ["b.ts"], ["c.ts"]]);
  });

  it("lists the files and starts no lint when every selected rule needs types", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const effective =
      '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-floating-promises":"error"}}]}';
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    const run = vi
      .spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: "a.ts\n" });

    const observed = runConfiguredOxlint({
      folder,
      repoRoot: folder,
      cli: "oxlint",
      config: "adopted.json",
      projection: "projected.json",
      disableConfiguration: "disable-inspection.json",
      rules: [{ kind: "typed", id: "typescript/no-floating-promises", options: [] }],
      sources: [{ fileName: "a.ts", source: "" }],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { state: "included", linted: ["a.ts"], sites: [], disables: [] },
    });
    expect(run).toHaveBeenCalledTimes(3);
  });

  it("fails as the tool when Oxlint cannot print the adopted configuration", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    const run = vi.spyOn(command, "runOxlintCommand").mockReturnValueOnce({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "parser-text", parser: "oxlint", text: "Failed to parse configuration" },
      },
    });

    const observed = runConfiguredOxlint({
      folder,
      repoRoot: folder,
      cli: "oxlint",
      config: "adopted.json",
      projection: "projected.json",
      disableConfiguration: "disable-inspection.json",
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: [{ fileName: "a.ts", source: "" }],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "parser-text", parser: "oxlint", text: "Failed to parse configuration" },
      },
    });
    expect(run).toHaveBeenCalledOnce();
  });

  it.each([
    {
      name: "printing the adopted configuration",
      launches: [
        { outcome: "ok", value: INCLUDED_CONFIGURATION },
        LAUNCH_FAILURE,
        { outcome: "ok", value: "a.ts\n" },
        { outcome: "ok", value: ONE_CLEAN_FILE },
      ],
      calls: 2,
    },
    {
      name: "listing the files",
      launches: [
        { outcome: "ok", value: INCLUDED_CONFIGURATION },
        { outcome: "ok", value: INCLUDED_CONFIGURATION },
        LAUNCH_FAILURE,
        { outcome: "ok", value: ONE_CLEAN_FILE },
      ],
      calls: 3,
    },
    {
      name: "linting the listed files",
      launches: [
        { outcome: "ok", value: INCLUDED_CONFIGURATION },
        { outcome: "ok", value: INCLUDED_CONFIGURATION },
        { outcome: "ok", value: "a.ts\n" },
        LAUNCH_FAILURE,
      ],
      calls: 4,
    },
  ] as const)("passes on Oxlint's own failure from $name", ({ launches, calls }) => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const [first, second, third, fourth] = launches;
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    const run = vi
      .spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce(first)
      .mockReturnValueOnce(second)
      .mockReturnValueOnce(third)
      .mockReturnValueOnce(fourth);

    const observed = runConfiguredOxlint({
      folder,
      repoRoot: folder,
      cli: "oxlint",
      config: "adopted.json",
      projection: "projected.json",
      disableConfiguration: "disable-inspection.json",
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: [{ fileName: "a.ts", source: "" }],
    });

    expect(observed).toEqual(LAUNCH_FAILURE);
    expect(run).toHaveBeenCalledTimes(calls);
  });

  it.each<OverridingRow>([
    {
      name: "the first override after the projection, with each selected rule it sets",
      projected:
        '{"overrides":[{"files":["**/*.ts"],"rules":{"eslint/max-params":"error","typescript/no-explicit-any":"error"}}]}',
      active:
        '{"overrides":[{"files":["**/*.ts"],"rules":{"eslint/max-params":"error","typescript/no-explicit-any":"error"}},{"files":["src/wide.ts"],"rules":{"eslint/max-params":"off","no-console":"warn","typescript/no-explicit-any":"off"}}]}',
      plugin: [],
      expected: {
        state: "not-included",
        overriding: {
          files: ["src/wide.ts"],
          rules: ["eslint/max-params", "typescript/no-explicit-any"],
        },
      },
    },
    {
      name: "the override after the last copy of the projection's first override",
      projected: '{"overrides":[{"files":["**/*.ts"],"rules":{"eslint/max-params":"error"}}]}',
      active:
        '{"overrides":[{"files":["**/*.ts"],"rules":{"eslint/max-params":"error"}},{"files":["**/*.ts"],"rules":{"eslint/max-params":"error"}},{"files":["src/wide.ts"],"rules":{"eslint/max-params":"off"}}]}',
      plugin: [],
      expected: {
        state: "not-included",
        overriding: { files: ["src/wide.ts"], rules: ["eslint/max-params"] },
      },
    },
    {
      name: "the override after the projection, past a different override before it",
      projected: '{"overrides":[{"files":["**/*.ts"],"rules":{"eslint/max-params":"error"}}]}',
      active:
        '{"overrides":[{"files":["src/early.ts"],"rules":{"eslint/max-params":"warn"}},{"files":["**/*.ts"],"rules":{"eslint/max-params":"error"}},{"files":["src/wide.ts"],"rules":{"eslint/max-params":"off"}}]}',
      plugin: [],
      expected: {
        state: "not-included",
        overriding: { files: ["src/wide.ts"], rules: ["eslint/max-params"] },
      },
    },
    {
      name: "no override when the configuration does not extend the projection at all",
      projected: '{"overrides":[{"files":["**/*.ts"],"rules":{"eslint/max-params":"error"}}]}',
      active: '{"overrides":[{"files":["src/wide.ts"],"rules":{"eslint/max-params":"off"}}]}',
      plugin: [],
      expected: { state: "not-included", overriding: undefined },
    },
    {
      name: "no override when the configuration loads a selected plugin from elsewhere",
      projected:
        '{"jsPlugins":[{"name":"hone","specifier":"@hailstails/hone/check.js"}],"overrides":[{"files":["**/*.ts"],"rules":{"eslint/max-params":"error"}}]}',
      active:
        '{"jsPlugins":[{"name":"hone","specifier":"./vendored-check.js"}],"overrides":[{"files":["**/*.ts"],"rules":{"eslint/max-params":"error"}},{"files":["src/wide.ts"],"rules":{"eslint/max-params":"off"}}]}',
      plugin: [
        {
          kind: "plugin",
          namespace: "hone",
          id: "hone/check",
          module: "check.js",
          options: [],
        },
      ],
      expected: { state: "not-included", overriding: undefined },
    },
  ])("names $name, and lints nothing", ({ projected, active, plugin, expected }) => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    const run = vi
      .spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce({ outcome: "ok", value: projected })
      .mockReturnValueOnce({ outcome: "ok", value: active });

    const observed = runConfiguredOxlint({
      folder,
      repoRoot: folder,
      cli: "oxlint",
      config: "adopted.json",
      projection: "projected.json",
      disableConfiguration: "disable-inspection.json",
      rules: [
        { kind: "native", id: "eslint/max-params", options: [] },
        { kind: "native", id: "typescript/no-explicit-any", options: [] },
        ...plugin,
      ],
      sources: [{ fileName: "src/wide.ts", source: "" }],
    });

    expect(observed).toEqual({ outcome: "ok", value: expected });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("measures a scoped projection raw, every selected rule on and nothing ignored, because its base override switches the scoped rule off", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const effective =
      '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"off"}},{"files":["**/__tests__/**/*.ts"],"excludeFiles":["**/*.d.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    const run = vi
      .spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: "src/__tests__/a.ts\n" })
      .mockReturnValueOnce({ outcome: "ok", value: ONE_CLEAN_FILE });

    const observed = runConfiguredOxlint({
      folder,
      repoRoot: folder,
      cli: "oxlint",
      config: "adopted.json",
      projection: "projected.json",
      disableConfiguration: "disable-inspection.json",
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: [{ fileName: "src/__tests__/a.ts", source: "" }],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { state: "included", linted: ["src/__tests__/a.ts"], sites: [], disables: [] },
    });
    expect(run).toHaveBeenNthCalledWith(4, {
      cli: "oxlint",
      folder,
      arguments: [
        "--config",
        expect.stringMatching(/[/\\]\.oxlintrc\.json$/u),
        "--disable-nested-config",
        "--no-error-on-unmatched-pattern",
        "--no-ignore",
        "--format=json",
        "--threads=1",
        "--",
        "src/__tests__/a.ts",
      ],
    });
  });

  it("fails as the tool when it cannot make the folder a raw measurement runs in", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const repoRoot = absolutePathSchema.parse("/absent-repository-for-a-raw-measurement");
    const effective =
      '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"off"}},{"files":["**/*.test.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    vi.spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: effective });

    const observed = runConfiguredOxlint({
      folder,
      repoRoot,
      cli: "oxlint",
      config: "adopted.json",
      projection: "projected.json",
      disableConfiguration: "disable-inspection.json",
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: [{ fileName: "src/__tests__/a.ts", source: "" }],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "temporary-directory-failed",
          failure: { kind: "parser-text", parser: "node", text: expect.stringMatching(/ENOENT/u) },
        },
      },
    });
  });

  it("measures raw when the adopted configuration turns types on, so Oxlint starts no type checker", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const adopted =
      '{"options":{"typeAware":true},"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    const run = vi
      .spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce({ outcome: "ok", value: INCLUDED_CONFIGURATION })
      .mockReturnValueOnce({ outcome: "ok", value: adopted })
      .mockReturnValueOnce({ outcome: "ok", value: "a.ts\n" })
      .mockReturnValueOnce({ outcome: "ok", value: ONE_CLEAN_FILE });

    const observed = runConfiguredOxlint({
      folder,
      repoRoot: folder,
      cli: "oxlint",
      config: "adopted.json",
      projection: "projected.json",
      disableConfiguration: "disable-inspection.json",
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: [{ fileName: "a.ts", source: "" }],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { state: "included", linted: ["a.ts"], sites: [], disables: [] },
    });
    expect(run).toHaveBeenNthCalledWith(4, {
      cli: "oxlint",
      folder,
      arguments: expect.not.arrayContaining(["adopted.json"]),
    });
  });

  it("leaves a rule that needs types out of the configuration a scoped projection is measured with", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const effective =
      '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"off","typescript/no-floating-promises":"error"}},{"files":["**/*.test.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
    const untyped = { kind: "native", id: "typescript/no-explicit-any", options: [] } as const;
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    vi.spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: "a.test.ts\n" })
      .mockReturnValueOnce({ outcome: "ok", value: ONE_CLEAN_FILE });
    const configuration = vi.spyOn(measurement, "createMeasurementConfiguration");

    runConfiguredOxlint({
      folder,
      repoRoot: folder,
      cli: "oxlint",
      config: "adopted.json",
      projection: "projected.json",
      disableConfiguration: "disable-inspection.json",
      rules: [untyped, { kind: "typed", id: "typescript/no-floating-promises", options: [] }],
      sources: [{ fileName: "a.test.ts", source: "" }],
    });

    expect(configuration).toHaveBeenCalledExactlyOnceWith([untyped]);
  });

  it("reports the diagnostic from a file the selected engine cannot read", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const effective =
      '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
    const output =
      '{"diagnostics":[{"message":"Failed to open file a.ts with error \\"stream did not contain valid UTF-8\\"","labels":[]}],"number_of_files":1,"number_of_rules":1}';
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    vi.spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: "a.ts\n" })
      .mockReturnValueOnce({ outcome: "ok", value: output });

    const observed = runConfiguredOxlint({
      folder,
      repoRoot: folder,
      cli: "oxlint",
      config: "adopted.json",
      projection: "projected.json",
      disableConfiguration: "disable-inspection.json",
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: [{ fileName: "a.ts", source: "// invalid UTF-8" }],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "parser-text",
          parser: "oxlint",
          text: 'Failed to open file a.ts with error "stream did not contain valid UTF-8"',
        },
      },
    });
  });

  it("fails as the tool when its listing names a file it was not given", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const effective =
      '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    vi.spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: effective })
      .mockReturnValueOnce({ outcome: "ok", value: "other.ts\n" });

    const observed = runConfiguredOxlint({
      folder,
      repoRoot: folder,
      cli: "oxlint",
      config: "adopted.json",
      projection: "projected.json",
      disableConfiguration: "disable-inspection.json",
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: [{ fileName: "a.ts", source: "" }],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "parser-text", parser: "oxlint", text: "other.ts" },
      },
    });
  });

  it.each([
    {
      name: "a file its configuration listed was not linted",
      configuration: INCLUDED_CONFIGURATION,
      linted: '{"diagnostics":[],"number_of_files":0,"number_of_rules":1}',
      kind: "oxlint-listed-files-unlinted",
    },
    {
      name: "a raw measurement ran without a selected rule",
      configuration:
        '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"off"}},{"files":["a.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}',
      linted: '{"diagnostics":[],"number_of_files":1,"number_of_rules":0}',
      kind: "oxlint-selected-rules-unmeasured",
    },
  ])("fails as the tool when $name", ({ configuration, linted, kind }) => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    vi.spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce({ outcome: "ok", value: configuration })
      .mockReturnValueOnce({ outcome: "ok", value: configuration })
      .mockReturnValueOnce({ outcome: "ok", value: "a.ts\n" })
      .mockReturnValueOnce({ outcome: "ok", value: linted });

    const observed = runConfiguredOxlint({
      folder,
      repoRoot: folder,
      cli: "oxlint",
      config: "adopted.json",
      projection: "projected.json",
      disableConfiguration: "disable-inspection.json",
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: [{ fileName: "a.ts", source: "" }],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind } },
    });
  });
});

describe("readEffectiveChecks", () => {
  it("preserves selected override order and ignores unrelated rules and plugins", () => {
    const rule = "typescript/no-explicit-any";
    const applicableFiles = ["**/*.ts"];
    const exceptionFiles = ["./debt.ts"];

    const effective = readEffectiveChecks({
      ids: new Set([rule]),
      namespaces: new Set(["hone"]),
      config: {
        jsPlugins: [
          "./author-plugin.mjs",
          { name: "adopter", specifier: "adopter-plugin" },
          { name: "hone", specifier: "@hailstails/hone/check.js" },
        ],
        overrides: [
          {
            files: applicableFiles,
            excludeFiles: [],
            rules: { [rule]: "error", "no-undef": "warn" },
          },
          { files: applicableFiles, excludeFiles: [], rules: { "no-unused-vars": "warn" } },
          { files: exceptionFiles, excludeFiles: [], rules: { [rule]: "off" } },
        ],
      },
    });

    expect(effective).toEqual({
      plugins: [{ name: "hone", specifier: "@hailstails/hone/check.js" }],
      overrides: [
        { files: applicableFiles, excludeFiles: [], rules: { [rule]: "error" } },
        { files: exceptionFiles, excludeFiles: [], rules: { [rule]: "off" } },
      ],
    });
  });

  it("keeps a selected override's excluded files, so a changed exclusion no longer matches the projection", () => {
    const rule = "typescript/no-explicit-any";

    const effective = readEffectiveChecks({
      ids: new Set([rule]),
      namespaces: new Set(["hone"]),
      config: {
        jsPlugins: [],
        overrides: [
          {
            files: ["**/*.test.{ts,tsx}"],
            excludeFiles: ["**/dist/**"],
            rules: { [rule]: "error" },
          },
        ],
      },
    });

    expect(effective).toEqual({
      plugins: [],
      overrides: [
        { files: ["**/*.test.{ts,tsx}"], excludeFiles: ["**/dist/**"], rules: { [rule]: "error" } },
      ],
    });
  });

  it("reads an override Oxlint prints without excluded files as excluding none", () => {
    const printed =
      '{ "plugins": null, "overrides": [{ "files": ["**/*.ts"], "env": null, "globals": null, "plugins": null, "rules": { "max-params": "deny" } }] }';

    const config = mapPrintedTextToConfig({ printed });

    expect(config).toEqual({
      outcome: "ok",
      value: {
        jsPlugins: [],
        overrides: [{ files: ["**/*.ts"], excludeFiles: [], rules: { "max-params": "deny" } }],
      },
    });
  });

  it("reports what Oxlint printed when it prints text instead of a configuration", () => {
    const printed =
      "typescript-eslint does not support TS 7.0.\nFailed to parse oxlint configuration file.\n";

    const config = mapPrintedTextToConfig({ printed });

    expect(config).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "parser-text",
          parser: "oxlint",
          text: "typescript-eslint does not support TS 7.0.\nFailed to parse oxlint configuration file.",
        },
      },
    });
  });

  it("fails as the tool when Oxlint prints JSON that is not a configuration", () => {
    const printed = '{ "overrides": [{ "rules": {} }] }';

    const config = mapPrintedTextToConfig({ printed });

    expect(config).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "oxlint-output-refused",
          output: "configuration",
          fields: [
            {
              kind: "field-refused",
              path: ["overrides", 0, "files"],
              refusal: { kind: "missing" },
            },
          ],
        },
      },
    });
  });

  it("says Oxlint printed no configuration when it prints nothing", () => {
    const printed = "\n";

    const config = mapPrintedTextToConfig({ printed });

    expect(config).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "oxlint-output-empty", output: "configuration" },
      },
    });
  });
});
