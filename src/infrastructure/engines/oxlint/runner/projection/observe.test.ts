import { assert, describe, expect, it, vi } from "vitest";

import type {
  FileReadResult,
  FileTextPort,
} from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import { bindCheck } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import type { runConfiguredOxlint } from "../toolchain/configured-oxlint.ts";
import { observeProjection } from "./observe.ts";

const ROOT_CONFIG = { projection: "hone.oxlint.json", config: ".oxlintrc.json" };

const PACKAGE_PATHS = {
  projection: "packages/app/hone.oxlint.json",
  file: "packages/app/src/value.ts",
  config: "packages/app/.oxlintrc.json",
  directory: "packages/app",
};

const PACKAGE_REPO_ROOT = "C:/repo";

const PATH = createDefaultPathPort({});

const PARAMETER_COUNT = "positional-parameters#parameter-count";

const PARAMETER_COUNT_CHECK = {
  ruleSet: TOOL_IDENTITY.ownRuleSet,
  engine: "oxlint",
  address: PARAMETER_COUNT,
  anchor: { kind: "keyword", keyword: "function" },
  pieceRoot: "/installed/parameter-count",
  settings: { rule: "eslint/max-params" },
  settingValues: {},
} satisfies Omit<Parameters<typeof bindCheck>[0], "edition">;

const PROJECTION_READ: FileReadResult = { outcome: "ok", value: "{}\n" };

const SOURCE_READ: FileReadResult = { outcome: "ok", value: "export const value = 1;" };

describe("observeProjection", () => {
  it("refuses a stale package projection even when the package has no checked files", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const file = createRepoPath("packages/app/hone.oxlint.json");
    assert(file.outcome === "ok");
    const config = createRepoPath("packages/app/.oxlintrc.json");
    assert(config.outcome === "ok");
    const configured = vi.fn<typeof runConfiguredOxlint>();
    const directory = createRepoPath("packages/app");
    assert(directory.outcome === "ok");

    const observation = observeProjection({
      scope: {
        directory: directory.value,
        file: file.value,
        config: config.value,
        files: [],
        generated: { kind: "write", file: file.value, text: "{}\n" },
      },
      repoRoot: repoRoot.value,
      testFiles: DEFAULT_TEST_FILES,
      rules: [],
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>(),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{}" }),
      },
      resolveCli: vi.fn(),
      disableConfiguration: "/install/disable-inspection.json",
      configured,
    });

    expect(observation).toStrictEqual({
      outcome: "ok",
      value: {
        state: "out-of-date",
        file: file.value,
        hits: [],
        measured: [],
        nativeExceptions: [],
      },
    });
    expect(configured).not.toHaveBeenCalled();
  });

  it("carries the override that comes after the projection, with the scope's config, when the scope is not included", () => {
    const packageRepoRoot = createAbsoluteRoot(PACKAGE_REPO_ROOT);
    assert(packageRepoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = PACKAGE_PATHS;
    assert(areRepoPaths(paths));
    const { projection, file, config, directory } = paths;
    const binding = bindCheck({ ...PARAMETER_COUNT_CHECK, edition: firstEdition.value });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce(PROJECTION_READ)
      .mockReturnValueOnce(SOURCE_READ);
    const override = { files: ["src/wide.ts"], rules: ["max-params"] };

    const observation = observeProjection({
      scope: {
        directory,
        file: projection,
        config,
        files: [file],
        generated: { kind: "write", file: projection, text: "{}\n" },
      },
      repoRoot: packageRepoRoot.value,
      testFiles: DEFAULT_TEST_FILES,
      rules: [{ binding, rule: { kind: "native", id: "eslint/max-params", options: [] } }],
      fileText: {
        read,
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      },
      resolveCli: vi.fn().mockReturnValue({ outcome: "ok", value: "/oxlint" }),
      disableConfiguration: "/install/disable-inspection.json",
      configured: vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
        outcome: "ok",
        value: { state: "not-included", overriding: override },
      }),
    });

    expect(observation).toEqual({
      outcome: "ok",
      value: {
        state: "not-included",
        file: "packages/app/hone.oxlint.json",
        hits: [],
        measured: [],
        nativeExceptions: [],
        overriding: {
          config: "packages/app/.oxlintrc.json",
          override,
        },
      },
    });
    expect(read.mock.calls).toEqual([
      [{ path: PATH.join({ segments: [packageRepoRoot.value, projection] }) }],
      [{ path: PATH.join({ segments: [packageRepoRoot.value, file] }) }],
    ]);
  });

  it("withholds measurement and lists a native exception for a check in a package's native suppressions", () => {
    const packageRepoRoot = createAbsoluteRoot(PACKAGE_REPO_ROOT);
    assert(packageRepoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { ...PACKAGE_PATHS, location: "packages/app/oxlint-suppressions.json" };
    assert(areRepoPaths(paths));
    const { projection, file, location, config, directory } = paths;
    const binding = bindCheck({ ...PARAMETER_COUNT_CHECK, edition: firstEdition.value });
    const counts = '{"src/value.ts":{"max-params":{"count":1}}}';
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce(PROJECTION_READ)
      .mockReturnValueOnce(SOURCE_READ)
      .mockReturnValueOnce({ outcome: "ok", value: counts });

    const observation = observeProjection({
      scope: {
        directory,
        file: projection,
        config,
        files: [file],
        generated: { kind: "write", file: projection, text: "{}\n" },
      },
      repoRoot: packageRepoRoot.value,
      testFiles: DEFAULT_TEST_FILES,
      rules: [{ binding, rule: { kind: "native", id: "eslint/max-params", options: [] } }],
      fileText: {
        read,
        exists: () => "present",
      },
      resolveCli: vi.fn().mockReturnValue({ outcome: "ok", value: "/oxlint" }),
      disableConfiguration: "/install/disable-inspection.json",
      configured: vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
        outcome: "ok",
        value: { state: "included", linted: ["src/value.ts"], sites: [], disables: [] },
      }),
    });

    expect(observation).toStrictEqual({
      outcome: "ok",
      value: {
        state: "current",
        file: projection,
        hits: [],
        measured: [],
        nativeExceptions: [{ kind: "suppression-entry", file, check: PARAMETER_COUNT, location }],
      },
    });
    expect(read.mock.calls).toEqual([
      [{ path: PATH.join({ segments: [packageRepoRoot.value, projection] }) }],
      [{ path: PATH.join({ segments: [packageRepoRoot.value, file] }) }],
      [{ path: PATH.join({ segments: [packageRepoRoot.value, location] }) }],
    ]);
  });

  it.each([
    {
      kind: "disable",
      sites: [],
      disables: [{ fileName: "src/other.ts", line: 1, text: "eslint-disable" }],
      detail: "Oxlint reported a disable in an unrequested file: src/other.ts",
    },
    {
      kind: "finding",
      sites: [
        { rule: "typescript/no-explicit-any", index: 1, line: 1, column: 11, spanText: "any" },
      ],
      disables: [],
      detail: "Oxlint reported a finding in an unrequested file",
    },
  ])("fails when Oxlint reports a $kind in an unrequested file", ({ sites, disables, detail }) => {
    const repoRoot = createAbsoluteRoot("C:/repo");
    assert(repoRoot.outcome === "ok");
    const projection = createRepoPath("hone.oxlint.json");
    assert(projection.outcome === "ok");
    const file = createRepoPath("src/value.ts");
    assert(file.outcome === "ok");
    const config = createRepoPath(".oxlintrc.json");
    assert(config.outcome === "ok");
    const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
      outcome: "ok",
      value: {
        state: "included",
        linted: ["src/value.ts"],
        sites,
        disables,
      },
    });

    const observation = observeProjection({
      scope: {
        directory: undefined,
        file: projection.value,
        config: config.value,
        files: [file.value],
        generated: { kind: "write", file: projection.value, text: "{}\n" },
      },
      repoRoot: repoRoot.value,
      testFiles: DEFAULT_TEST_FILES,
      rules: [],
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{}\n" }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      },
      resolveCli: vi
        .fn<Parameters<typeof observeProjection>[0]["resolveCli"]>()
        .mockReturnValue({ outcome: "ok", value: "/oxlint" }),
      disableConfiguration: "/install/disable-inspection.json",
      configured,
    });

    expect(observation).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail,
      },
    });
  });

  it("hits and measures a test-scoped check only at test files", () => {
    const repoRoot = createAbsoluteRoot("C:/repo");
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { ...ROOT_CONFIG, production: "src/value.ts", test: "src/value.test.ts" };
    assert(areRepoPaths(paths));
    const { projection, config, production, test } = paths;
    const binding = bindCheck({
      ...PARAMETER_COUNT_CHECK,
      edition: firstEdition.value,
      scope: "tests",
    });
    const site = { rule: "eslint/max-params", line: 1, column: 1, spanText: "{}" };
    const sites = [
      { ...site, index: 0 },
      { ...site, index: 1 },
    ];
    const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
      outcome: "ok",
      value: {
        state: "included",
        linted: ["src/value.ts", "src/value.test.ts"],
        sites,
        disables: [],
      },
    });

    const observation = observeProjection({
      scope: {
        directory: undefined,
        file: projection,
        config,
        files: [production, test],
        generated: { kind: "write", file: projection, text: "{}\n" },
      },
      repoRoot: repoRoot.value,
      testFiles: DEFAULT_TEST_FILES,
      rules: [{ binding, rule: { kind: "native", id: "eslint/max-params", options: [] } }],
      fileText: { read: () => PROJECTION_READ, exists: () => "absent" },
      resolveCli: vi.fn().mockReturnValue({ outcome: "ok", value: "/oxlint" }),
      disableConfiguration: "/install/disable-inspection.json",
      configured,
    });

    expect(observation).toEqual({
      outcome: "ok",
      value: {
        state: "current",
        file: projection,
        hits: [
          { check: PARAMETER_COUNT, file: test, anchor: { line: 1, column: 1 }, snippet: "{}" },
        ],
        measured: [{ file: test, check: PARAMETER_COUNT }],
        nativeExceptions: [],
      },
    });
  });

  it("lists an unlinted file as ignored by a test-scoped check only at test files", () => {
    const repoRoot = createAbsoluteRoot("C:/repo");
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { ...ROOT_CONFIG, production: "src/skipped.ts", test: "src/skipped.test.ts" };
    assert(areRepoPaths(paths));
    const { projection, config, production, test } = paths;
    const binding = bindCheck({
      ...PARAMETER_COUNT_CHECK,
      edition: firstEdition.value,
      scope: "tests",
    });
    const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
      outcome: "ok",
      value: { state: "included", linted: [], sites: [], disables: [] },
    });

    const observation = observeProjection({
      scope: {
        directory: undefined,
        file: projection,
        config,
        files: [production, test],
        generated: { kind: "write", file: projection, text: "{}\n" },
      },
      repoRoot: repoRoot.value,
      testFiles: DEFAULT_TEST_FILES,
      rules: [{ binding, rule: { kind: "native", id: "eslint/max-params", options: [] } }],
      fileText: { read: () => PROJECTION_READ, exists: () => "absent" },
      resolveCli: vi.fn().mockReturnValue({ outcome: "ok", value: "/oxlint" }),
      disableConfiguration: "/install/disable-inspection.json",
      configured,
    });

    expect(observation).toEqual({
      outcome: "ok",
      value: {
        state: "current",
        file: projection,
        hits: [],
        measured: [],
        nativeExceptions: [{ kind: "ignore", file: test, check: PARAMETER_COUNT }],
      },
    });
  });

  it.each([
    { at: "a production file", checked: "src/value.ts", measured: [], nativeExceptions: [] },
    {
      at: "a test file",
      checked: "src/value.test.ts",
      measured: [{ file: "src/value.test.ts", check: PARAMETER_COUNT }],
      nativeExceptions: [
        {
          kind: "inline-disable",
          file: "src/value.test.ts",
          line: 1,
          text: "// oxlint-disable-next-line max-params",
          check: PARAMETER_COUNT,
          reach: "one-check",
          extent: "lines",
        },
      ],
    },
  ] as const)(
    "reads a disable comment as a test-scoped check's exception only at test files, at $at",
    ({ checked, measured, nativeExceptions }) => {
      const repoRoot = createAbsoluteRoot("C:/repo");
      assert(repoRoot.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const paths = { ...ROOT_CONFIG, file: checked };
      assert(areRepoPaths(paths));
      const { projection, config, file } = paths;
      const binding = bindCheck({
        ...PARAMETER_COUNT_CHECK,
        edition: firstEdition.value,
        scope: "tests",
      });
      const disable = {
        fileName: checked,
        line: 1,
        text: "// oxlint-disable-next-line max-params",
      };
      const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
        outcome: "ok",
        value: { state: "included", linted: [checked], sites: [], disables: [disable] },
      });

      const observation = observeProjection({
        scope: {
          directory: undefined,
          file: projection,
          config,
          files: [file],
          generated: { kind: "write", file: projection, text: "{}\n" },
        },
        repoRoot: repoRoot.value,
        testFiles: DEFAULT_TEST_FILES,
        rules: [{ binding, rule: { kind: "native", id: "eslint/max-params", options: [] } }],
        fileText: { read: () => PROJECTION_READ, exists: () => "absent" },
        resolveCli: vi.fn().mockReturnValue({ outcome: "ok", value: "/oxlint" }),
        disableConfiguration: "/install/disable-inspection.json",
        configured,
      });

      expect(observation).toStrictEqual({
        outcome: "ok",
        value: {
          state: "current",
          file: projection,
          hits: [],
          measured,
          nativeExceptions,
        },
      });
    },
  );

  it.each([
    {
      edition: "1",
      hit: {
        check: PARAMETER_COUNT,
        file: "src/value.ts",
        anchor: { line: 1, column: 1 },
        snippet: "{}",
      },
    },
    {
      edition: "2",
      hit: {
        check: PARAMETER_COUNT,
        file: "src/value.ts",
        anchor: { line: 1, column: 1 },
        snippet: "{}",
        specifics: { "flagged-name": "item_count" },
      },
    },
  ] as const)(
    "reports a flagged name from its edition, at edition $edition",
    ({ edition, hit }) => {
      const repoRoot = createAbsoluteRoot("C:/repo");
      assert(repoRoot.outcome === "ok");
      const bound = createEdition(edition);
      assert(bound.outcome === "ok");
      const introduced = createEdition("2");
      assert(introduced.outcome === "ok");
      const paths = { ...ROOT_CONFIG, file: "src/value.ts" };
      assert(areRepoPaths(paths));
      const { projection, config, file } = paths;
      const binding = bindCheck({
        ...PARAMETER_COUNT_CHECK,
        edition: bound.value,
        findingSpecificsFrom: { "flagged-name": introduced.value },
      });
      const site = { rule: "eslint/max-params", index: 0, line: 1, column: 1 };
      const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
        outcome: "ok",
        value: {
          state: "included",
          linted: ["src/value.ts"],
          sites: [{ ...site, spanText: "item_count: number" }],
          disables: [],
        },
      });

      const observation = observeProjection({
        scope: {
          directory: undefined,
          file: projection,
          config,
          files: [file],
          generated: { kind: "write", file: projection, text: "{}\n" },
        },
        repoRoot: repoRoot.value,
        testFiles: DEFAULT_TEST_FILES,
        rules: [{ binding, rule: { kind: "native", id: "eslint/max-params", options: [] } }],
        fileText: { read: () => PROJECTION_READ, exists: () => "absent" },
        resolveCli: vi.fn().mockReturnValue({ outcome: "ok", value: "/oxlint" }),
        disableConfiguration: "/install/disable-inspection.json",
        configured,
      });

      expect(observation).toStrictEqual({
        outcome: "ok",
        value: {
          state: "current",
          file: projection,
          hits: [hit],
          measured: [{ file, check: PARAMETER_COUNT }],
          nativeExceptions: [],
        },
      });
    },
  );
});
