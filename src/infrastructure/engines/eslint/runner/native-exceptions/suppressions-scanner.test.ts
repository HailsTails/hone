import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type { SelectedRule } from "./package-script-scanner.ts";
import {
  scriptSuppressionEntries,
  suppressionEntriesFor,
  suppressionEntriesOf,
} from "./suppressions-scanner.ts";

const DEFAULT_LOCATION = "eslint-suppressions.json";
const SCRIPT_LOCATION = "ci/lint-suppressions.json";
const REPO_ROOT = "/repo";
const WINDOWS_REPO_ROOT = "C:\\repo";
const posixPath = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });
const windowsPath = createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" });
const NESTED_LOCATION = "packages/a/eslint-suppressions.json";
const PACKAGE_DIRECTORY = "packages/a";

const createClassrule = (request: { readonly classSyntax: ClauseAddress }): SelectedRule => ({
  ruleId: "hone/no-class-authoring",
  clause: request.classSyntax,
});
const createTmprule = (request: { readonly probeNoTmpFiles: ClauseAddress }): SelectedRule => ({
  ruleId: "probe-lint/no-tmp-files",
  clause: request.probeNoTmpFiles,
});

const suppressionsText =
  '{"src/a.ts":{"hone/no-class-authoring":{"count":2},"no-console":{"count":1}},"src/b.ts":{"probe-lint/no-tmp-files":{"count":1},"hone/no-class-authoring":{"count":1}},"src/c.ts":{"no-console":{"count":4}}}';

describe("suppressionEntriesOf", () => {
  it("reports one suppression-entry per file and selected rule id present, at the suppressions file's location", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const probeNoTmpFiles = createClauseAddress("probe/PD-1#no-tmp-files");
    assert(probeNoTmpFiles.outcome === "ok");
    const classrule = createClassrule({ classSyntax: classSyntax.value });
    const tmprule = createTmprule({ probeNoTmpFiles: probeNoTmpFiles.value });
    const defaultLocation = createRepoPath(DEFAULT_LOCATION);
    assert(defaultLocation.outcome === "ok");

    const suppressionEntries = suppressionEntriesOf({
      location: defaultLocation.value,
      keysRelativeTo: "repo-root",
      text: suppressionsText,
      selectedRules: [classrule, tmprule],
    });

    expect(suppressionEntries).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "suppression-entry",
          clause: classSyntax.value,
          file: "src/a.ts",
          location: "eslint-suppressions.json",
        },
        {
          kind: "suppression-entry",
          clause: probeNoTmpFiles.value,
          file: "src/b.ts",
          location: "eslint-suppressions.json",
        },
        {
          kind: "suppression-entry",
          clause: classSyntax.value,
          file: "src/b.ts",
          location: "eslint-suppressions.json",
        },
      ],
    });
  });

  it("reports nothing for entries naming only rules that are not selected", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classrule = createClassrule({ classSyntax: classSyntax.value });
    const defaultLocation = createRepoPath(DEFAULT_LOCATION);
    assert(defaultLocation.outcome === "ok");

    const suppressionEntries = suppressionEntriesOf({
      location: defaultLocation.value,
      keysRelativeTo: "repo-root",
      text: '{"src/c.ts":{"no-console":{"count":4}}}',
      selectedRules: [classrule],
    });

    expect(suppressionEntries).toEqual({ outcome: "ok", value: [] });
  });

  it("reports a dormant entry for a selected rule, whose file holds no finding", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classrule = createClassrule({ classSyntax: classSyntax.value });
    const scriptLocation = createRepoPath(SCRIPT_LOCATION);
    assert(scriptLocation.outcome === "ok");

    const suppressionEntries = suppressionEntriesOf({
      location: scriptLocation.value,
      keysRelativeTo: "repo-root",
      text: '{"src/clean.ts":{"hone/no-class-authoring":{"count":1}}}',
      selectedRules: [classrule],
    });

    expect(suppressionEntries).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "suppression-entry",
          clause: classSyntax.value,
          file: "src/clean.ts",
          location: "ci/lint-suppressions.json",
        },
      ],
    });
  });

  it("does not match a rule id that only extends a selected one", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classrule = createClassrule({ classSyntax: classSyntax.value });
    const defaultLocation = createRepoPath(DEFAULT_LOCATION);
    assert(defaultLocation.outcome === "ok");

    const suppressionEntries = suppressionEntriesOf({
      location: defaultLocation.value,
      keysRelativeTo: "repo-root",
      text: '{"src/a.ts":{"hone/no-class-authoring-x":{"count":1}}}',
      selectedRules: [classrule],
    });

    expect(suppressionEntries).toEqual({ outcome: "ok", value: [] });
  });

  it("reports malformed JSON as tool-failed", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classrule = createClassrule({ classSyntax: classSyntax.value });
    const defaultLocation = createRepoPath(DEFAULT_LOCATION);
    assert(defaultLocation.outcome === "ok");

    const suppressionEntries = suppressionEntriesOf({
      location: defaultLocation.value,
      keysRelativeTo: "repo-root",
      text: `{ "src/a.ts": `,
      selectedRules: [classrule],
    });

    expect(suppressionEntries).toMatchObject({ outcome: "failed", error: { kind: "tool-failed" } });
  });
});

describe("suppressionEntriesOf with keys relative to a directory", () => {
  it("reads a nested eslint-suppressions.json's keys relative to its own directory, giving repo-relative files", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classrule = createClassrule({ classSyntax: classSyntax.value });
    const paths = everyOk({
      entries: [NESTED_LOCATION, PACKAGE_DIRECTORY] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [nestedLocation, packageDirectory] = paths.value;

    const suppressionEntries = suppressionEntriesOf({
      location: nestedLocation,
      keysRelativeTo: packageDirectory,
      text: '{"src/x.ts":{"hone/no-class-authoring":{"count":1}}}',
      selectedRules: [classrule],
    });

    expect(suppressionEntries).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "suppression-entry",
          clause: classSyntax.value,
          file: "packages/a/src/x.ts",
          location: "packages/a/eslint-suppressions.json",
        },
      ],
    });
  });

  it("reads a script-named file's keys relative to the declaring package.json's directory, not the file's own", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classrule = createClassrule({ classSyntax: classSyntax.value });
    const paths = everyOk({
      entries: [SCRIPT_LOCATION, PACKAGE_DIRECTORY] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [scriptLocation, packageDirectory] = paths.value;

    const suppressionEntries = suppressionEntriesOf({
      location: scriptLocation,
      keysRelativeTo: packageDirectory,
      text: '{"src/x.ts":{"hone/no-class-authoring":{"count":1}}}',
      selectedRules: [classrule],
    });

    expect(suppressionEntries).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "suppression-entry",
          clause: classSyntax.value,
          file: "packages/a/src/x.ts",
          location: "ci/lint-suppressions.json",
        },
      ],
    });
  });
});

describe("scriptSuppressionEntries", () => {
  it("reads a script-named file declared in a nested package.json with keys relative to that package's directory", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classrule = createClassrule({ classSyntax: classSyntax.value });
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const paths = everyOk({
      entries: [SCRIPT_LOCATION, PACKAGE_DIRECTORY] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [scriptLocation, packageDirectory] = paths.value;
    const fileText: FileTextPort = {
      read: vi.fn().mockReturnValue({
        outcome: "ok",
        value: '{"src/x.ts":{"hone/no-class-authoring":{"count":1}}}',
      }),
      exists: vi.fn().mockReturnValue("present"),
      write: vi.fn(),
    };

    const scriptSuppressionEntriesOutcome = scriptSuppressionEntries({
      fileText,
      path: posixPath,
      repoRoot: repoRoot.value,
      location: scriptLocation,
      keysRelativeTo: packageDirectory,
      selectedRules: [classrule],
    });

    expect(scriptSuppressionEntriesOutcome).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "suppression-entry",
          clause: classSyntax.value,
          file: "packages/a/src/x.ts",
          location: "ci/lint-suppressions.json",
        },
      ],
    });
  });

  it("reads the script-named suppressions file under the repo root and reports its entries", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classrule = createClassrule({ classSyntax: classSyntax.value });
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

    const entries = scriptSuppressionEntries({
      fileText,
      path: posixPath,
      repoRoot: repoRoot.value,
      location: scriptLocation.value,
      keysRelativeTo: "repo-root",
      selectedRules: [classrule],
    });

    expect(entries).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "suppression-entry",
          clause: classSyntax.value,
          file: "src/a.ts",
          location: "ci/lint-suppressions.json",
        },
      ],
    });
    expect(read).toHaveBeenCalledWith({ path: "/repo/ci/lint-suppressions.json" });
  });

  it("reports a script-named suppressions file that is absent as file-unreadable at its location", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classrule = createClassrule({ classSyntax: classSyntax.value });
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

    const entries = scriptSuppressionEntries({
      fileText,
      path: posixPath,
      repoRoot: repoRoot.value,
      location: scriptLocation.value,
      keysRelativeTo: "repo-root",
      selectedRules: [classrule],
    });

    expect(entries).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: "ci/lint-suppressions.json", detail: "ENOENT" },
    });
  });
});

describe("scriptSuppressionEntries on Windows", () => {
  it("reads the script-named suppressions file at its Windows form under the repo root", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classrule = createClassrule({ classSyntax: classSyntax.value });
    const windowsRepoRoot = createAbsoluteRoot(WINDOWS_REPO_ROOT);
    assert(windowsRepoRoot.outcome === "ok");
    const scriptLocation = createRepoPath(SCRIPT_LOCATION);
    assert(scriptLocation.outcome === "ok");
    const read = vi.fn().mockReturnValue({ outcome: "ok", value: "{}" });
    const fileText: FileTextPort = {
      read,
      exists: vi.fn().mockReturnValue("present"),
      write: vi.fn(),
    };

    scriptSuppressionEntries({
      fileText,
      path: windowsPath,
      repoRoot: windowsRepoRoot.value,
      location: scriptLocation.value,
      keysRelativeTo: "repo-root",
      selectedRules: [classrule],
    });

    expect(read.mock.calls).toEqual([[{ path: "C:\\repo\\ci\\lint-suppressions.json" }]]);
  });
});

describe("suppressionEntriesFor", () => {
  it("keeps the check address and resolves package-relative suppressions", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classrule = createClassrule({ classSyntax: classSyntax.value });
    const paths = everyOk({
      entries: [NESTED_LOCATION, PACKAGE_DIRECTORY] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [nestedLocation, packageDirectory] = paths.value;

    const suppressionEntriesForOutcome = suppressionEntriesFor({
      location: nestedLocation,
      keysRelativeTo: packageDirectory,
      suppressions: {
        "src/app.ts": { "hone/no-class-authoring": { count: 1 }, "no-console": { count: 3 } },
      },
      selectedRules: [
        { ruleId: classrule.ruleId, subject: { check: "authored-class-or-this#class-keyword" } },
      ],
    });

    expect(suppressionEntriesForOutcome).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "suppression-entry",
          check: "authored-class-or-this#class-keyword",
          file: "packages/a/src/app.ts",
          location: "packages/a/eslint-suppressions.json",
        },
      ],
    });
  });
});
