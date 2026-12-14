import { afterEach, describe, expect, it, vi } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { readEffectiveChecks, runConfiguredOxlint } from "./configured-oxlint.ts";
import * as command from "./oxlint-command.ts";
import * as posixArgument from "./posix-argument.ts";

afterEach(() => vi.restoreAllMocks());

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

  it("lints POSIX files whose arguments come to far past 12,000 bytes in one listing and one lint launch", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const effective =
      '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
    const clean = '{"diagnostics":[],"number_of_files":3,"number_of_rules":1}';
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    vi.spyOn(posixArgument, "measurePosixOxlintArgument").mockReturnValue(40_000);
    const run = vi
      .spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce(effective)
      .mockReturnValueOnce(effective)
      .mockReturnValueOnce("a.ts\nb.ts\nc.ts\n")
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
        { fileName: "a.ts", source: "" },
        { fileName: "b.ts", source: "" },
        { fileName: "c.ts", source: "" },
      ],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { state: "included", linted: ["a.ts", "b.ts", "c.ts"], sites: [], disables: [] },
    });
    expect(run).toHaveBeenCalledTimes(4);
  });

  it("starts a new POSIX listing and lint launch once the measured file arguments pass 256 KiB", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const effective =
      '{"overrides":[{"files":["**/*.ts"],"rules":{"typescript/no-explicit-any":"error"}}]}';
    const firstBatchClean = '{"diagnostics":[],"number_of_files":2,"number_of_rules":1}';
    const secondBatchClean = '{"diagnostics":[],"number_of_files":1,"number_of_rules":1}';
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");
    const measure = vi.spyOn(posixArgument, "measurePosixOxlintArgument").mockReturnValue(100_000);
    const run = vi
      .spyOn(command, "runOxlintCommand")
      .mockReturnValueOnce(effective)
      .mockReturnValueOnce(effective)
      .mockReturnValueOnce("a.ts\nb.ts\n")
      .mockReturnValueOnce(firstBatchClean)
      .mockReturnValueOnce("c.ts\n")
      .mockReturnValueOnce(secondBatchClean);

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
