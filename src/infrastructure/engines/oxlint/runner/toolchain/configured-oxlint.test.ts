import { afterEach, describe, expect, it, vi } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { readEffectiveChecks, runConfiguredOxlint } from "./configured-oxlint.ts";
import * as command from "./oxlint-command.ts";

afterEach(() => vi.restoreAllMocks());

const INCLUDED_CONFIGURATION =
  '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
const ONE_CLEAN_FILE = '{"diagnostics":[],"number_of_files":1,"number_of_rules":1}';
const LAUNCH_FAILURE = {
  outcome: "failed",
  error: { kind: "tool-failed", detail: "Oxlint exited with status 2" },
} as const;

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

  it("fails as the tool when Oxlint cannot print the adopted configuration", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    const run = vi.spyOn(command, "runOxlintCommand").mockReturnValueOnce({
      outcome: "failed",
      error: { kind: "tool-failed", detail: "Failed to parse configuration" },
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
      error: { kind: "tool-failed", detail: "Failed to parse configuration" },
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
          { files: applicableFiles, rules: { [rule]: "error", "no-undef": "warn" } },
          { files: applicableFiles, rules: { "no-unused-vars": "warn" } },
          { files: exceptionFiles, rules: { [rule]: "off" } },
        ],
      },
    });

    expect(effective).toEqual({
      plugins: [{ name: "hone", specifier: "@hailstails/hone/check.js" }],
      overrides: [
        { files: applicableFiles, rules: { [rule]: "error" } },
        { files: exceptionFiles, rules: { [rule]: "off" } },
      ],
    });
  });
});
