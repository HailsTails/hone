import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type { MisnamedRuleId, SelectedNamedCheck } from "../checks-runner/checks-run-types.ts";
import type { LintedFile } from "../toolchain/eslint-instance.ts";
import { createNamedLintedFindings, parseableFile } from "./checks-lint-findings.ts";
import type { LinesReader } from "./source-lines.ts";

const EXPLICIT_ANY: SelectedNamedCheck = {
  ruleSet: TOOL_RULE_SET,
  reported: [],
  address: "untyped-value#explicit-any",
  symptom: "untyped-value",
  ruleId: "hone/untyped-value#explicit-any",
  options: [],
};

const POSIX = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const REPO_ROOT = "/repo";

const createFindings = (request: {
  readonly linted: LintedFile;
  readonly repoRoot: AbsolutePath;
}) =>
  createNamedLintedFindings({
    linted: request.linted,
    path: POSIX,
    repoRoot: request.repoRoot,
    sourceLines: vi
      .fn<LinesReader>()
      .mockReturnValue({ outcome: "ok", value: ["", "", "  const a: any = 1;"] }),
    selected: [EXPLICIT_ANY],
    testFiles: DEFAULT_TEST_FILES,
    checkRuleIds: [EXPLICIT_ANY.ruleId],
    versionOneRuleIds: [],
  });

const NO_MISNAMED: readonly MisnamedRuleId[] = [];

describe("createNamedLintedFindings", () => {
  it("gives a rule's message as a named hit at its line and column, cuts its source snippet, and measures the check", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const findings = createFindings({
      linted: {
        filePath: "/repo/src/a.ts",
        messages: [{ ruleId: EXPLICIT_ANY.ruleId, line: 3, column: 10, message: "any" }],
      },
      repoRoot: repoRoot.value,
    });

    expect(findings).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: "src/a.ts",
            anchor: { line: 3, column: 9 },
            snippet: "const a: any = 1;",
            check: "untyped-value#explicit-any",
          },
        ],
        nativeExceptions: [],
        measured: [{ check: "untyped-value#explicit-any", file: "src/a.ts" }],
        inapplicable: [],
        misnamedRuleIds: NO_MISNAMED,
      },
    });
  });

  it("names the flagged text of a spanned message for a check that reports flagged names", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const findings = createNamedLintedFindings({
      linted: {
        filePath: "/repo/src/a.ts",
        messages: [
          {
            ruleId: EXPLICIT_ANY.ruleId,
            line: 1,
            column: 5,
            endLine: 1,
            endColumn: 15,
            message: "misnamed",
          },
        ],
      },
      path: POSIX,
      repoRoot: repoRoot.value,
      sourceLines: vi
        .fn<LinesReader>()
        .mockReturnValue({ outcome: "ok", value: ["let item_count = 0;"] }),
      selected: [{ ...EXPLICIT_ANY, reported: ["flagged-name"] }],
      testFiles: DEFAULT_TEST_FILES,
      checkRuleIds: [EXPLICIT_ANY.ruleId],
      versionOneRuleIds: [],
    });

    expect(findings).toStrictEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: "src/a.ts",
            anchor: { line: 1, column: 4 },
            snippet: "let item_count = 0;",
            check: "untyped-value#explicit-any",
            specifics: { "flagged-name": "item_count" },
          },
        ],
        nativeExceptions: [],
        measured: [{ check: "untyped-value#explicit-any", file: "src/a.ts" }],
        inapplicable: [],
        misnamedRuleIds: NO_MISNAMED,
      },
    });
  });

  it("measures nothing on a file with a message that names no rule", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const findings = createFindings({
      linted: {
        filePath: "/repo/src/a.ts",
        messages: [{ ruleId: null, line: 1, column: 1, message: "odd" }],
      },
      repoRoot: repoRoot.value,
    });

    expect(findings).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        measured: [],
        inapplicable: [],
        misnamedRuleIds: NO_MISNAMED,
      },
    });
  });

  it("gives no hit, measures nothing and says the check does not apply for a test-scoped check at a production file", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const findings = createNamedLintedFindings({
      linted: {
        filePath: "/repo/src/a.ts",
        messages: [{ ruleId: EXPLICIT_ANY.ruleId, line: 3, column: 10, message: "any" }],
      },
      path: POSIX,
      repoRoot: repoRoot.value,
      sourceLines: vi
        .fn<LinesReader>()
        .mockReturnValue({ outcome: "ok", value: ["", "", "  const a: any = 1;"] }),
      selected: [{ ...EXPLICIT_ANY, scope: "tests" }],
      testFiles: DEFAULT_TEST_FILES,
      checkRuleIds: [EXPLICIT_ANY.ruleId],
      versionOneRuleIds: [],
    });

    expect(findings).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        measured: [],
        inapplicable: [{ check: "untyped-value#explicit-any", file: "src/a.ts" }],
        misnamedRuleIds: NO_MISNAMED,
      },
    });
  });

  it("measures a check at a file one of its rules reaches, whatever its other rules reach", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const findings = createNamedLintedFindings({
      linted: { filePath: "/repo/src/a.ts", messages: [] },
      path: POSIX,
      repoRoot: repoRoot.value,
      sourceLines: vi.fn<LinesReader>().mockReturnValue({ outcome: "ok", value: [] }),
      selected: [
        { ...EXPLICIT_ANY, scope: "tests" },
        { ...EXPLICIT_ANY, scope: "production" },
      ],
      testFiles: DEFAULT_TEST_FILES,
      checkRuleIds: [EXPLICIT_ANY.ruleId],
      versionOneRuleIds: [],
    });

    expect(findings).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        measured: [{ check: "untyped-value#explicit-any", file: "src/a.ts" }],
        inapplicable: [],
        misnamedRuleIds: NO_MISNAMED,
      },
    });
  });

  it("gives a test-scoped check's hit at a test file", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const findings = createNamedLintedFindings({
      linted: {
        filePath: "/repo/src/a.test.ts",
        messages: [{ ruleId: EXPLICIT_ANY.ruleId, line: 3, column: 10, message: "any" }],
      },
      path: POSIX,
      repoRoot: repoRoot.value,
      sourceLines: vi
        .fn<LinesReader>()
        .mockReturnValue({ outcome: "ok", value: ["", "", "  const a: any = 1;"] }),
      selected: [{ ...EXPLICIT_ANY, scope: "tests" }],
      testFiles: DEFAULT_TEST_FILES,
      checkRuleIds: [EXPLICIT_ANY.ruleId],
      versionOneRuleIds: [],
    });

    expect(findings).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: "src/a.test.ts",
            anchor: { line: 3, column: 9 },
            snippet: "const a: any = 1;",
            check: "untyped-value#explicit-any",
          },
        ],
        nativeExceptions: [],
        measured: [{ check: "untyped-value#explicit-any", file: "src/a.test.ts" }],
        inapplicable: [],
        misnamedRuleIds: NO_MISNAMED,
      },
    });
  });

  it("gives a hit ESLint reports under a Windows path at its POSIX repository path", () => {
    const repoRoot = createAbsoluteRoot("C:\\repo");
    assert(repoRoot.outcome === "ok");
    const sourceLines = vi
      .fn<LinesReader>()
      .mockReturnValue({ outcome: "ok", value: ["", "", "  const a: any = 1;"] });

    const findings = createNamedLintedFindings({
      linted: {
        filePath: "C:\\repo\\src\\a.ts",
        messages: [{ ruleId: EXPLICIT_ANY.ruleId, line: 3, column: 10, message: "any" }],
      },
      path: createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" }),
      repoRoot: repoRoot.value,
      sourceLines,
      selected: [EXPLICIT_ANY],
      testFiles: DEFAULT_TEST_FILES,
      checkRuleIds: [EXPLICIT_ANY.ruleId],
      versionOneRuleIds: [],
    });

    expect(findings).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: "src/a.ts",
            anchor: { line: 3, column: 9 },
            snippet: "const a: any = 1;",
            check: "untyped-value#explicit-any",
          },
        ],
        nativeExceptions: [],
        measured: [{ check: "untyped-value#explicit-any", file: "src/a.ts" }],
        inapplicable: [],
        misnamedRuleIds: NO_MISNAMED,
      },
    });
    expect(sourceLines).toHaveBeenCalledExactlyOnceWith({ file: "src/a.ts" });
  });

  it("never reads the source of a file with no hit", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sourceLines = vi.fn<LinesReader>().mockReturnValue({ outcome: "ok", value: ["unread"] });

    const findings = createNamedLintedFindings({
      linted: { filePath: "/repo/src/a.ts", messages: [] },
      path: POSIX,
      repoRoot: repoRoot.value,
      sourceLines,
      selected: [EXPLICIT_ANY],
      testFiles: DEFAULT_TEST_FILES,
      checkRuleIds: [EXPLICIT_ANY.ruleId],
      versionOneRuleIds: [],
    });

    expect(findings).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        measured: [{ check: "untyped-value#explicit-any", file: "src/a.ts" }],
        inapplicable: [],
        misnamedRuleIds: NO_MISNAMED,
      },
    });
    expect(sourceLines).not.toHaveBeenCalled();
  });

  it("reads a file's source once for all its hits", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sourceLines = vi
      .fn<LinesReader>()
      .mockReturnValue({ outcome: "ok", value: ["first;", "second;"] });

    const findings = createNamedLintedFindings({
      linted: {
        filePath: "/repo/src/a.ts",
        messages: [
          { ruleId: EXPLICIT_ANY.ruleId, line: 1, column: 1, message: "any" },
          { ruleId: EXPLICIT_ANY.ruleId, line: 2, column: 1, message: "any" },
        ],
      },
      path: POSIX,
      repoRoot: repoRoot.value,
      sourceLines,
      selected: [EXPLICIT_ANY],
      testFiles: DEFAULT_TEST_FILES,
      checkRuleIds: [EXPLICIT_ANY.ruleId],
      versionOneRuleIds: [],
    });

    expect(findings).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: "src/a.ts",
            anchor: { line: 1, column: 0 },
            snippet: "first;",
            check: "untyped-value#explicit-any",
          },
          {
            file: "src/a.ts",
            anchor: { line: 2, column: 0 },
            snippet: "second;",
            check: "untyped-value#explicit-any",
          },
        ],
        nativeExceptions: [],
        measured: [{ check: "untyped-value#explicit-any", file: "src/a.ts" }],
        inapplicable: [],
        misnamedRuleIds: NO_MISNAMED,
      },
    });
    expect(sourceLines.mock.calls).toEqual([[{ file: "src/a.ts" }]]);
  });

  it("fails as its source read does when a file with a hit can't be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const filePath = createRepoPath("src/a.ts");
    assert(filePath.outcome === "ok");
    const sourceLines = vi.fn<LinesReader>().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file: filePath.value, detail: "EACCES" },
    });

    const findings = createNamedLintedFindings({
      linted: {
        filePath: "/repo/src/a.ts",
        messages: [{ ruleId: EXPLICIT_ANY.ruleId, line: 1, column: 1, message: "any" }],
      },
      path: POSIX,
      repoRoot: repoRoot.value,
      sourceLines,
      selected: [EXPLICIT_ANY],
      testFiles: DEFAULT_TEST_FILES,
      checkRuleIds: [EXPLICIT_ANY.ruleId],
      versionOneRuleIds: [],
    });

    expect(findings).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: "src/a.ts", detail: "EACCES" },
    });
  });

  it("fails as an unparseable file when a message is fatal", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const findings = createFindings({
      linted: {
        filePath: "/repo/src/a.ts",
        messages: [{ ruleId: null, line: 1, column: 1, message: "Parsing error", fatal: true }],
      },
      repoRoot: repoRoot.value,
    });

    expect(findings).toEqual({
      outcome: "failed",
      error: { kind: "file-unparseable", file: "src/a.ts", detail: "Parsing error" },
    });
  });

  it("fails when ESLint linted a file outside the repository", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const findings = createFindings({
      linted: { filePath: "/elsewhere/a.ts", messages: [] },
      repoRoot: repoRoot.value,
    });

    expect(findings).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "linted-outside-repository", path: "/elsewhere/a.ts" },
      },
    });
  });
});

describe("parseableFile", () => {
  it("gives the repository path of a linted file with no fatal message", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");

    const parseable = parseableFile({
      linted: { filePath: "/repo/src/a.ts", messages: [] },
      path: POSIX,
      repoRoot: repoRoot.value,
    });

    expect(parseable).toEqual({
      outcome: "ok",
      value: "src/a.ts",
    });
  });

  it("fails as unparseable, naming the file, on a fatal message", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");

    const parseable = parseableFile({
      linted: {
        filePath: "/repo/src/a.ts",
        messages: [{ ruleId: null, line: 1, column: 1, message: "Parsing error", fatal: true }],
      },
      path: POSIX,
      repoRoot: repoRoot.value,
    });

    expect(parseable).toEqual({
      outcome: "failed",
      error: { kind: "file-unparseable", file: "src/a.ts", detail: "Parsing error" },
    });
  });
});
