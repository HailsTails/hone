import { assert, describe, expect, it, vi } from "vitest";

import type {
  FileReadResult,
  FileTextPort,
} from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import { bindCheck } from "../../../../../domain/runner/check-binding.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import type { runConfiguredOxlint } from "../toolchain/configured-oxlint.ts";
import { observeProjection } from "./observe.ts";

const PROJECTION = repoPathOf("hone.oxlint.json");
const TEST_FILE = repoPathOf("src/value.test.ts");
const PROJECT_SCOPE = {
  directory: undefined,
  file: PROJECTION,
  config: repoPathOf(".oxlintrc.json"),
  files: [repoPathOf("src/value.ts"), TEST_FILE],
  generated: { kind: "write", file: PROJECTION, text: "{}\n" },
} as const;

const PACKAGE_REPO_ROOT = "C:/repo";

const PARAMETER_COUNT = "positional-parameters#parameter-count";

const PARAMETER_COUNT_CHECK = {
  ruleSet: TOOL_IDENTITY.ownRuleSet,
  engine: "oxlint",
  address: PARAMETER_COUNT,
  anchor: { kind: "keyword", keyword: "function" },
  pieceRoot: "/installed/parameter-count",
  settings: { rule: "eslint/max-params" },
  checkSettings: {},
} satisfies Omit<Parameters<typeof bindCheck>[0], "edition">;

const PROJECTION_READ: FileReadResult = { outcome: "ok", value: "{}\n" };

const SOURCE_READ: FileReadResult = { outcome: "ok", value: "export const value = 1;" };

const SUPPRESSIONS_READ: FileReadResult = {
  outcome: "ok",
  value: '{"src/value.ts":{"max-params":{"count":1}}}',
};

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

    expect(observation).toEqual({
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
    const wideOverride = { files: ["src/wide.ts"], rules: ["max-params"] };
    const packageRepoRoot = createAbsoluteRoot(PACKAGE_REPO_ROOT);
    assert(packageRepoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = repoPathOf("packages/app/hone.oxlint.json");
    const file = repoPathOf("packages/app/src/value.ts");
    const config = repoPathOf("packages/app/.oxlintrc.json");
    const directory = repoPathOf("packages/app");
    const binding = bindCheck({ ...PARAMETER_COUNT_CHECK, edition: firstEdition.value });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce(PROJECTION_READ)
      .mockReturnValueOnce(SOURCE_READ);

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
        value: { state: "not-included", overriding: wideOverride },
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
          override: wideOverride,
        },
      },
    });
  });

  it("withholds measurement for the selected file and check in a package's native suppressions", () => {
    const packageRepoRoot = createAbsoluteRoot(PACKAGE_REPO_ROOT);
    assert(packageRepoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createRepoPath("packages/app/hone.oxlint.json");
    assert(projection.outcome === "ok");
    const file = createRepoPath("packages/app/src/value.ts");
    assert(file.outcome === "ok");
    const location = createRepoPath("packages/app/oxlint-suppressions.json");
    assert(location.outcome === "ok");
    const config = createRepoPath("packages/app/.oxlintrc.json");
    assert(config.outcome === "ok");
    const binding = bindCheck({ ...PARAMETER_COUNT_CHECK, edition: firstEdition.value });
    const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
      outcome: "ok",
      value: { state: "included", linted: ["src/value.ts"], sites: [], disables: [] },
    });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce(PROJECTION_READ)
      .mockReturnValueOnce(SOURCE_READ)
      .mockReturnValueOnce(SUPPRESSIONS_READ);
    const directory = createRepoPath("packages/app");
    assert(directory.outcome === "ok");

    const observation = observeProjection({
      scope: {
        directory: directory.value,
        file: projection.value,
        config: config.value,
        files: [file.value],
        generated: { kind: "write", file: projection.value, text: "{}\n" },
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
      configured,
    });

    assert(observation.outcome === "ok");
    expect(observation.value.state).toBe("current");
    expect(observation.value.measured).toEqual([]);
    expect(read).toHaveBeenLastCalledWith({
      path: expect.stringContaining("oxlint-suppressions.json"),
    });
  });

  it("lists the selected file and check in a package's native suppressions as a native exception", () => {
    const packageRepoRoot = createAbsoluteRoot(PACKAGE_REPO_ROOT);
    assert(packageRepoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createRepoPath("packages/app/hone.oxlint.json");
    assert(projection.outcome === "ok");
    const file = createRepoPath("packages/app/src/value.ts");
    assert(file.outcome === "ok");
    const location = createRepoPath("packages/app/oxlint-suppressions.json");
    assert(location.outcome === "ok");
    const config = createRepoPath("packages/app/.oxlintrc.json");
    assert(config.outcome === "ok");
    const binding = bindCheck({ ...PARAMETER_COUNT_CHECK, edition: firstEdition.value });
    const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
      outcome: "ok",
      value: { state: "included", linted: ["src/value.ts"], sites: [], disables: [] },
    });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce(PROJECTION_READ)
      .mockReturnValueOnce(SOURCE_READ)
      .mockReturnValueOnce(SUPPRESSIONS_READ);
    const directory = createRepoPath("packages/app");
    assert(directory.outcome === "ok");

    const observation = observeProjection({
      scope: {
        directory: directory.value,
        file: projection.value,
        config: config.value,
        files: [file.value],
        generated: { kind: "write", file: projection.value, text: "{}\n" },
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
      configured,
    });

    assert(observation.outcome === "ok");
    expect(observation.value.nativeExceptions).toEqual([
      {
        kind: "suppression-entry",
        file: file.value,
        check: PARAMETER_COUNT,
        location: location.value,
      },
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
      sites: [{ rule: "typescript/no-explicit-any", index: 1, line: 1, column: 11 }],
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
    const scopedSites = [
      { rule: "eslint/max-params", index: 0, line: 1, column: 1 },
      { rule: "eslint/max-params", index: 1, line: 1, column: 1 },
    ];
    const repoRoot = createAbsoluteRoot("C:/repo");
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const binding = bindCheck({
      ...PARAMETER_COUNT_CHECK,
      edition: firstEdition.value,
      scope: "tests",
    });
    const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
      outcome: "ok",
      value: {
        state: "included",
        linted: ["src/value.ts", "src/value.test.ts"],
        sites: scopedSites,
        disables: [],
      },
    });

    const observation = observeProjection({
      scope: PROJECT_SCOPE,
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
        file: PROJECTION,
        hits: [
          {
            check: PARAMETER_COUNT,
            file: TEST_FILE,
            anchor: { line: 1, column: 1 },
            snippet: "{}",
          },
        ],
        measured: [{ file: TEST_FILE, check: PARAMETER_COUNT }],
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

  it("reads a disable comment as a test-scoped check's exception only at test files", () => {
    const scopedDisableException = {
      kind: "inline-disable",
      file: "src/value.test.ts",
      line: 1,
      text: "// oxlint-disable-next-line max-params",
      check: PARAMETER_COUNT,
      reach: "one-check",
      extent: "lines",
    };
    const scopedDisables = [
      { fileName: "src/value.ts", line: 1, text: "// oxlint-disable-next-line max-params" },
      { fileName: "src/value.test.ts", line: 1, text: "// oxlint-disable-next-line max-params" },
    ];
    const repoRoot = createAbsoluteRoot("C:/repo");
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const binding = bindCheck({
      ...PARAMETER_COUNT_CHECK,
      edition: firstEdition.value,
      scope: "tests",
    });
    const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
      outcome: "ok",
      value: {
        state: "included",
        linted: ["src/value.ts", "src/value.test.ts"],
        sites: [],
        disables: scopedDisables,
      },
    });

    const observation = observeProjection({
      scope: PROJECT_SCOPE,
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
        file: PROJECTION,
        hits: [],
        measured: [{ file: TEST_FILE, check: PARAMETER_COUNT }],
        nativeExceptions: [scopedDisableException],
      },
    });
  });
});
