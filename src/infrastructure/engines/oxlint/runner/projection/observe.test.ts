import { assert, describe, expect, it, vi } from "vitest";

import type {
  FileReadResult,
  FileTextPort,
} from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import { bindCheck } from "../../../../../domain/runner/check-binding.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import type { runConfiguredOxlint } from "../toolchain/configured-oxlint.ts";
import { observeProjection } from "./observe.ts";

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

  it.each([
    {
      name: "the override that comes after the projection, with the scope's config",
      overriding: { files: ["src/wide.ts"], rules: ["max-params"] },
      cause: {
        kind: "oxlint-override-after-projection",
        config: "packages/app/.oxlintrc.json",
        rules: ["max-params"],
        files: ["src/wide.ts"],
      },
    },
    {
      name: "that nothing extends the projection when no override follows it",
      overriding: undefined,
      cause: { kind: "oxlint-projection-not-extended" },
    },
  ])("gives $name as why the scope is not included", ({ overriding, cause }) => {
    const packageRepoRoot = createAbsoluteRoot(PACKAGE_REPO_ROOT);
    assert(packageRepoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({
      entries: [
        "packages/app/hone.oxlint.json",
        "packages/app/src/value.ts",
        "packages/app/.oxlintrc.json",
        "packages/app",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projection, file, config, directory] = paths.value;
    const binding = bindCheck({ ...PARAMETER_COUNT_CHECK, edition: firstEdition.value });
    const contents: Record<string, FileReadResult> = {
      [PATH.join({ segments: [packageRepoRoot.value, projection] })]: PROJECTION_READ,
      [PATH.join({ segments: [packageRepoRoot.value, file] })]: SOURCE_READ,
    };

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
        read: ({ path }) => contents[path],
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      },
      resolveCli: vi.fn().mockReturnValue({ outcome: "ok", value: "/oxlint" }),
      disableConfiguration: "/install/disable-inspection.json",
      configured: vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
        outcome: "ok",
        value: { state: "not-included", overriding },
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
        cause,
      },
    });
  });

  it("withholds measurement and lists a native exception for a check in a package's native suppressions", () => {
    const packageRepoRoot = createAbsoluteRoot(PACKAGE_REPO_ROOT);
    assert(packageRepoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({
      entries: [
        "packages/app/hone.oxlint.json",
        "packages/app/src/value.ts",
        "packages/app/oxlint-suppressions.json",
        "packages/app/.oxlintrc.json",
        "packages/app",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projection, file, location, config, directory] = paths.value;
    const binding = bindCheck({ ...PARAMETER_COUNT_CHECK, edition: firstEdition.value });
    const counts = '{"src/value.ts":{"max-params":{"count":1}}}';
    const contents: Record<string, FileReadResult> = {
      [PATH.join({ segments: [packageRepoRoot.value, projection] })]: PROJECTION_READ,
      [PATH.join({ segments: [packageRepoRoot.value, file] })]: SOURCE_READ,
      [PATH.join({ segments: [packageRepoRoot.value, location] })]: {
        outcome: "ok",
        value: counts,
      },
    };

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
      fileText: { read: ({ path }) => contents[path], exists: () => "present" },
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
  });

  it("fails as the tool's failure when Oxlint reports a disable in a file it was not asked to lint", () => {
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
        sites: [],
        disables: [{ fileName: "src/other.ts", line: 1, text: "eslint-disable" }],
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
        detail: {
          kind: "oxlint-disable-unrequested",
          files: ["src/other.ts"],
        },
      },
    });
  });

  it("hits and measures a test-scoped check only at test files", () => {
    const repoRoot = createAbsoluteRoot("C:/repo");
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({
      entries: ["hone.oxlint.json", ".oxlintrc.json", "src/value.ts", "src/value.test.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projection, config, production, test] = paths.value;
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
    const paths = everyOk({
      entries: [
        "hone.oxlint.json",
        ".oxlintrc.json",
        "src/skipped.ts",
        "src/skipped.test.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projection, config, production, test] = paths.value;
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
      const paths = everyOk({
        entries: ["hone.oxlint.json", ".oxlintrc.json", checked] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [projection, config, file] = paths.value;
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
      const paths = everyOk({
        entries: ["hone.oxlint.json", ".oxlintrc.json", "src/value.ts"] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [projection, config, file] = paths.value;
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

  it("says which source could not be read, and lints nothing", () => {
    const repoRoot = createAbsoluteRoot("C:/repo");
    assert(repoRoot.outcome === "ok");
    const paths = everyOk({
      entries: ["hone.oxlint.json", ".oxlintrc.json", "src/value.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projection, config, file] = paths.value;
    const configured = vi.fn<typeof runConfiguredOxlint>();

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
      rules: [],
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce(PROJECTION_READ)
          .mockReturnValueOnce({
            outcome: "failed",
            error: {
              kind: "unreadable",
              path: "C:/repo/src/value.ts",
              detail: { kind: "parser-text", parser: "node", text: "EACCES" },
            },
          }),
        exists: () => "absent",
      },
      resolveCli: vi.fn(),
      disableConfiguration: "/install/disable-inspection.json",
      configured,
    });

    expect(observation).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        file: "src/value.ts",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });
    expect(configured).not.toHaveBeenCalled();
  });

  it("runs Oxlint in a package scope's own folder, and at the repository root for the root scope", () => {
    const repoRoot = createAbsoluteRoot("C:/repo");
    assert(repoRoot.outcome === "ok");
    const paths = everyOk({
      entries: [
        "packages/app/hone.oxlint.json",
        "packages/app/.oxlintrc.json",
        "packages/app/src/value.ts",
        "packages/app",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projection, config, file, directory] = paths.value;
    const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
      outcome: "ok",
      value: { state: "not-included", overriding: undefined },
    });
    const scope = {
      file: projection,
      config,
      files: [file],
      generated: { kind: "write", file: projection, text: "{}\n" },
    } as const;
    const request = {
      repoRoot: repoRoot.value,
      testFiles: DEFAULT_TEST_FILES,
      rules: [],
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue(PROJECTION_READ),
        exists: vi.fn<FileTextPort["exists"]>(),
      },
      resolveCli: vi
        .fn<Parameters<typeof observeProjection>[0]["resolveCli"]>()
        .mockReturnValue({ outcome: "ok", value: "/oxlint" }),
      disableConfiguration: "/install/disable-inspection.json",
      configured,
    };

    observeProjection({ ...request, scope: { ...scope, directory } });
    observeProjection({ ...request, scope: { ...scope, directory: undefined } });

    const [[inPackage], [atRoot]] = configured.mock.calls;

    expect(inPackage.folder).toBe("C:/repo/packages/app");
    expect(atRoot.folder).toBe("C:/repo");
  });
});
