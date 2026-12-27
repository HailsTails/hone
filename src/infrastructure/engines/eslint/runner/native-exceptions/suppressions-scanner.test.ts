import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import {
  mapSuppressionsToExceptions,
  mapTextToSuppressionsFile,
  createSuppressionsReader,
} from "./suppressions-scanner.ts";

const DEFAULT_LOCATION = "eslint-suppressions.json";
const SCRIPT_LOCATION = "ci/lint-suppressions.json";
const REPO_ROOT = "/repo";
const posixPath = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

describe("mapSuppressionsToExceptions", () => {
  it("reports one suppression-entry per file and selected rule id present, at the suppressions file's location", () => {
    const defaultLocation = createRepoPath(DEFAULT_LOCATION);
    assert(defaultLocation.outcome === "ok");

    const suppressionEntries = mapSuppressionsToExceptions({
      location: defaultLocation.value,
      keysRelativeTo: "repo-root",
      suppressions: {
        "src/a.ts": { "hone/no-class-authoring": { count: 2 }, "no-console": { count: 1 } },
        "src/b.ts": {
          "probe-lint/no-tmp-files": { count: 1 },
          "hone/no-class-authoring": { count: 1 },
        },
        "src/c.ts": { "no-console": { count: 4 } },
      },
      selectedRules: [
        {
          ruleId: "hone/no-class-authoring",
          subject: { check: "authored-class-or-this#class-keyword" },
        },
        { ruleId: "probe-lint/no-tmp-files", subject: { check: "temporary-file-probe#tmp-file" } },
      ],
    });

    expect(suppressionEntries).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "suppression-entry",
          check: "authored-class-or-this#class-keyword",
          file: "src/a.ts",
          location: "eslint-suppressions.json",
        },
        {
          kind: "suppression-entry",
          check: "temporary-file-probe#tmp-file",
          file: "src/b.ts",
          location: "eslint-suppressions.json",
        },
        {
          kind: "suppression-entry",
          check: "authored-class-or-this#class-keyword",
          file: "src/b.ts",
          location: "eslint-suppressions.json",
        },
      ],
    });
  });

  it("reports nothing for entries naming only rules that are not selected", () => {
    const defaultLocation = createRepoPath(DEFAULT_LOCATION);
    assert(defaultLocation.outcome === "ok");

    const suppressionEntries = mapSuppressionsToExceptions({
      location: defaultLocation.value,
      keysRelativeTo: "repo-root",
      suppressions: { "src/c.ts": { "no-console": { count: 4 } } },
      selectedRules: [
        {
          ruleId: "hone/no-class-authoring",
          subject: { check: "authored-class-or-this#class-keyword" },
        },
      ],
    });

    expect(suppressionEntries).toEqual({ outcome: "ok", value: [] });
  });

  it("reports a dormant entry for a selected rule, whose file holds no finding", () => {
    const scriptLocation = createRepoPath(SCRIPT_LOCATION);
    assert(scriptLocation.outcome === "ok");

    const suppressionEntries = mapSuppressionsToExceptions({
      location: scriptLocation.value,
      keysRelativeTo: "repo-root",
      suppressions: { "src/clean.ts": { "hone/no-class-authoring": { count: 1 } } },
      selectedRules: [
        {
          ruleId: "hone/no-class-authoring",
          subject: { check: "authored-class-or-this#class-keyword" },
        },
      ],
    });

    expect(suppressionEntries).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "suppression-entry",
          check: "authored-class-or-this#class-keyword",
          file: "src/clean.ts",
          location: "ci/lint-suppressions.json",
        },
      ],
    });
  });

  it("does not match a rule id that only extends a selected one", () => {
    const defaultLocation = createRepoPath(DEFAULT_LOCATION);
    assert(defaultLocation.outcome === "ok");

    const suppressionEntries = mapSuppressionsToExceptions({
      location: defaultLocation.value,
      keysRelativeTo: "repo-root",
      suppressions: { "src/a.ts": { "hone/no-class-authoring-x": { count: 1 } } },
      selectedRules: [
        {
          ruleId: "hone/no-class-authoring",
          subject: { check: "authored-class-or-this#class-keyword" },
        },
      ],
    });

    expect(suppressionEntries).toEqual({ outcome: "ok", value: [] });
  });

  it("reads keys relative to the declaring package's directory, not the file's own, giving repo-relative files", () => {
    const scriptLocation = createRepoPath(SCRIPT_LOCATION);
    assert(scriptLocation.outcome === "ok");
    const packageDirectory = createRepoPath("packages/a");
    assert(packageDirectory.outcome === "ok");

    const suppressionEntries = mapSuppressionsToExceptions({
      location: scriptLocation.value,
      keysRelativeTo: packageDirectory.value,
      suppressions: { "src/x.ts": { "hone/no-class-authoring": { count: 1 } } },
      selectedRules: [
        {
          ruleId: "hone/no-class-authoring",
          subject: { check: "authored-class-or-this#class-keyword" },
        },
      ],
    });

    expect(suppressionEntries).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "suppression-entry",
          check: "authored-class-or-this#class-keyword",
          file: "packages/a/src/x.ts",
          location: "ci/lint-suppressions.json",
        },
      ],
    });
  });

  it("is tool-failed, naming the suppressions file and the key, when a key leads outside the repository", () => {
    const scriptLocation = createRepoPath(SCRIPT_LOCATION);
    assert(scriptLocation.outcome === "ok");
    const packageDirectory = createRepoPath("packages/a");
    assert(packageDirectory.outcome === "ok");

    const suppressionEntries = mapSuppressionsToExceptions({
      location: scriptLocation.value,
      keysRelativeTo: packageDirectory.value,
      suppressions: { "../../../b.ts": { "hone/no-class-authoring": { count: 1 } } },
      selectedRules: [],
    });

    expect(suppressionEntries).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "suppression-outside-repository",
          location: "ci/lint-suppressions.json",
          key: "../../../b.ts",
        },
      },
    });
  });
});

describe("mapTextToSuppressionsFile", () => {
  it("reports content the schema refuses as tool-failed, naming the file and the field", () => {
    const scriptLocation = createRepoPath(SCRIPT_LOCATION);
    assert(scriptLocation.outcome === "ok");

    const suppressionsFile = mapTextToSuppressionsFile({
      location: scriptLocation.value,
      text: '{ "src/a.ts": { "no-console": { "count": "two" } } }',
    });

    expect(suppressionsFile).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "suppressions-refused",
          location: "ci/lint-suppressions.json",
          fields: [
            {
              kind: "field-refused",
              path: ["src/a.ts", "no-console", "count"],
              refusal: { kind: "wrong-type", type: "number" },
            },
          ],
        },
      },
    });
  });

  it("reports malformed JSON as tool-failed", () => {
    const defaultLocation = createRepoPath(DEFAULT_LOCATION);
    assert(defaultLocation.outcome === "ok");

    const suppressionsFile = mapTextToSuppressionsFile({
      location: defaultLocation.value,
      text: `{ "src/a.ts": `,
    });

    expect(suppressionsFile).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "suppressions-unparseable",
          location: "eslint-suppressions.json",
          detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
        },
      },
    });
  });
});

describe("createSuppressionsReader", () => {
  it("reads the suppressions file under the repo root and reports its parsed content", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const scriptLocation = createRepoPath(SCRIPT_LOCATION);
    assert(scriptLocation.outcome === "ok");
    const read = vi.fn().mockReturnValue({
      outcome: "ok",
      value: '{"src/a.ts":{"hone/no-class-authoring":{"count":1}}}',
    });
    const fileText: FileTextPort = {
      read,
      exists: vi.fn().mockReturnValue("present"),
      write: vi.fn(),
    };
    const reader = createSuppressionsReader({
      fileText,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const suppressionsFile = reader({ location: scriptLocation.value });

    const asked = read.mock.calls;
    expect(suppressionsFile).toEqual({
      outcome: "ok",
      value: { "src/a.ts": { "hone/no-class-authoring": { count: 1 } } },
    });
    expect(asked).toEqual([[{ path: "/repo/ci/lint-suppressions.json" }]]);
  });

  it("reports an absent suppressions file as file-unreadable at its location", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const scriptLocation = createRepoPath(SCRIPT_LOCATION);
    assert(scriptLocation.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn().mockReturnValue({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/ci/lint-suppressions.json", detail: "ENOENT" },
      }),
      exists: vi.fn().mockReturnValue("absent"),
      write: vi.fn(),
    };
    const reader = createSuppressionsReader({
      fileText,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const suppressionsFile = reader({ location: scriptLocation.value });

    expect(suppressionsFile).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: "ci/lint-suppressions.json", detail: "ENOENT" },
    });
  });

  it("reads the suppressions file at its Windows form under the repo root", () => {
    const windowsPath = createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" });
    const windowsRepoRoot = createAbsoluteRoot("C:\\repo");
    assert(windowsRepoRoot.outcome === "ok");
    const scriptLocation = createRepoPath(SCRIPT_LOCATION);
    assert(scriptLocation.outcome === "ok");
    const read = vi.fn().mockReturnValue({ outcome: "ok", value: "{}" });
    const fileText: FileTextPort = {
      read,
      exists: vi.fn().mockReturnValue("present"),
      write: vi.fn(),
    };
    const reader = createSuppressionsReader({
      fileText,
      path: windowsPath,
      repoRoot: windowsRepoRoot.value,
    });

    const suppressionsFile = reader({ location: scriptLocation.value });

    const asked = read.mock.calls;
    expect(suppressionsFile).toEqual({ outcome: "ok", value: {} });
    expect(asked).toEqual([[{ path: "C:\\repo\\ci\\lint-suppressions.json" }]]);
  });
});
