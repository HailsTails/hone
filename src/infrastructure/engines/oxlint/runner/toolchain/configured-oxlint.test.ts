import { afterEach, describe, expect, it, vi } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import type { SelectedOxlintRule } from "../selected-rule.ts";
import {
  type ConfiguredOxlintResult,
  mapPrintedTextToConfig,
  readEffectiveChecks,
  runConfiguredOxlint,
} from "./configured-oxlint.ts";
import * as command from "./oxlint-command.ts";

afterEach(() => vi.restoreAllMocks());

type OverridingRow = {
  readonly name: string;
  readonly projected: string;
  readonly active: string;
  readonly plugin: readonly SelectedOxlintRule[];
  readonly expected: ConfiguredOxlintResult;
};

const SCOPED_EFFECTIVE =
  '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"off"}},{"files":["**/__tests__/**/*.ts"],"excludeFiles":["**/*.d.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';

const MEASURED_CLEAN = '{"diagnostics":[],"number_of_files":1,"number_of_rules":1}';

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
      .mockReturnValueOnce(effective)
      .mockReturnValueOnce(effective)
      .mockReturnValueOnce("a b.ts")
      .mockReturnValueOnce(clean)
      .mockReturnValueOnce("ab.ts")
      .mockReturnValueOnce(clean);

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
      .mockReturnValueOnce(projected)
      .mockReturnValueOnce(active);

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
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    const run = vi
      .spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce(SCOPED_EFFECTIVE)
      .mockReturnValueOnce(SCOPED_EFFECTIVE)
      .mockReturnValueOnce("src/__tests__/a.ts\n")
      .mockReturnValueOnce(MEASURED_CLEAN);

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
    expect(run).toHaveBeenNthCalledWith(
      4,
      expect.objectContaining({
        arguments: expect.arrayContaining([
          "--no-ignore",
          expect.stringMatching(/\.oxlintrc\.json$/u),
        ]),
      }),
    );
  });

  it("reports the diagnostic from a file the selected engine cannot read", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const effective =
      '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
    const output =
      '{"diagnostics":[{"message":"Failed to open file a.ts with error \\"stream did not contain valid UTF-8\\"","labels":[]}],"number_of_files":1,"number_of_rules":1}';
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    vi.spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce(effective)
      .mockReturnValueOnce(effective)
      .mockReturnValueOnce("a.ts\n")
      .mockReturnValueOnce(output);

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
        detail: 'Failed to open file a.ts with error "stream did not contain valid UTF-8"',
      },
    });
  });

  it("fails as the tool when its listing names a file it was not given", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const effective =
      '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    vi.spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce(effective)
      .mockReturnValueOnce(effective)
      .mockReturnValueOnce("other.ts\n");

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
      error: { kind: "tool-failed", detail: "other.ts" },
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
      jsPlugins: [],
      overrides: [{ files: ["**/*.ts"], excludeFiles: [], rules: { "max-params": "deny" } }],
    });
  });
});
