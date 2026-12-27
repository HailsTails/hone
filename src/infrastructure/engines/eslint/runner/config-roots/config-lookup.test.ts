import { assert, describe, expect, it, vi } from "vitest";

import type {
  FileReadResult,
  FileTextPort,
} from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import type { FilePresence } from "../../../../../domain/repository/file-presence.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { mapTextToJson } from "../../../../content-files/parsed-json.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { createConfigLookup, readConfigLookup } from "./config-lookup.ts";

const REPO = "/repo";

const path = createPathPort({ flavour: "posix", workingDirectory: () => "/elsewhere" });

const ESLINT_9 = { outcome: "ok", value: '{ "version": "9.39.5" }' } satisfies FileReadResult;

const ESLINT_10 = { outcome: "ok", value: '{ "version": "10.11.0" }' } satisfies FileReadResult;

const UNREAD = {
  outcome: "failed",
  error: { kind: "unreadable", path: "/repo", detail: "absent" },
} satisfies FileReadResult;

const createFileTextPort = (request: {
  readonly eslintPackage: FileReadResult;
  readonly packageManifest: FileReadResult;
  readonly rootConfig: FilePresence;
}) =>
  ({
    read: vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce(request.eslintPackage)
      .mockReturnValueOnce(request.packageManifest),
    exists: vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValue(request.rootConfig),
    write: vi.fn<FileTextPort["write"]>(),
  }) satisfies FileTextPort;

describe("createConfigLookup", () => {
  it("looks configs up nearest to each file for a nearest-to-file lookup", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const fileText = createFileTextPort({
      eslintPackage: UNREAD,
      packageManifest: UNREAD,
      rootConfig: "present",
    });

    const lookup = createConfigLookup({
      fileText,
      path,
      repoRoot: repoRoot.value,
      trackedPaths: [],
      settingsFile: "hone.config.json",
      lookup: "nearest-to-file",
    });

    expect(lookup).toEqual({ outcome: "ok", value: { kind: "nearest-to-file" } });
  });

  it("names the first root config file it finds for a repository-root lookup", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const fileText = createFileTextPort({
      eslintPackage: UNREAD,
      packageManifest: UNREAD,
      rootConfig: "present",
    });

    const lookup = createConfigLookup({
      fileText,
      path,
      repoRoot: repoRoot.value,
      trackedPaths: [],
      settingsFile: "hone.config.json",
      lookup: "repository-root",
    });

    expect(lookup).toEqual({
      outcome: "ok",
      value: { kind: "repository-root", configFile: "/repo/eslint.config.mjs" },
    });
    expect(fileText.exists.mock.calls).toEqual([
      [{ path: "/repo/eslint.config.js" }],
      [{ path: "/repo/eslint.config.mjs" }],
    ]);
  });

  it("names the settings file it was given when the repository root has no config for a root-only lookup", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const fileText = createFileTextPort({
      eslintPackage: UNREAD,
      packageManifest: UNREAD,
      rootConfig: "absent",
    });

    const lookup = createConfigLookup({
      fileText,
      path,
      repoRoot: repoRoot.value,
      trackedPaths: [],
      settingsFile: "hone.config.json",
      lookup: "repository-root",
    });

    expect(lookup).toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail: { kind: "root-config-missing", settingsFile: "hone.config.json" },
      },
    });
  });
});

describe("readConfigLookup", () => {
  it.each([
    { name: "ESLint 10", eslintPackage: ESLINT_10, packageManifest: UNREAD },
    {
      name: "an ESLint that is not installed at the repository root",
      eslintPackage: UNREAD,
      packageManifest: UNREAD,
    },
    {
      name: "ESLint 9 started with --flag v10_config_lookup_from_file",
      eslintPackage: ESLINT_9,
      packageManifest: {
        outcome: "ok",
        value: '{ "scripts": { "lint": "eslint --flag v10_config_lookup_from_file ." } }',
      },
    },
    {
      name: "ESLint 9 started with --flag=unstable_config_lookup_from_file",
      eslintPackage: ESLINT_9,
      packageManifest: {
        outcome: "ok",
        value:
          '{ "scripts": { "lint": "pnpm exec eslint --flag=unstable_config_lookup_from_file ." } }',
      },
    },
  ] as const)("looks configs up nearest to each file for $name", (answers) => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");
    const fileText = createFileTextPort({ ...answers, rootConfig: "present" });

    const lookup = readConfigLookup({
      fileText,
      path,
      repoRoot: repoRoot.value,
      trackedPaths: [packageManifest.value],
      declared: undefined,
    });

    expect(lookup).toEqual({ outcome: "ok", value: "nearest-to-file" });
  });

  it("looks only at the root config for ESLint 9 started without the lookup flag", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");
    const fileText = createFileTextPort({
      eslintPackage: ESLINT_9,
      packageManifest: {
        outcome: "ok",
        value: '{ "scripts": { "lint": "eslint ." } }',
      },
      rootConfig: "present",
    });

    const lookup = readConfigLookup({
      fileText,
      path,
      repoRoot: repoRoot.value,
      trackedPaths: [packageManifest.value],
      declared: undefined,
    });

    expect(lookup).toEqual({ outcome: "ok", value: "repository-root" });
    expect(fileText.read.mock.calls).toEqual([
      [{ path: "/repo/node_modules/eslint/package.json" }],
      [{ path: "/repo/package.json" }],
    ]);
  });

  it("fails as the tool's own, naming the file, when a tracked package.json does not parse", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const packageManifest = createRepoPath("packages/app/package.json");
    assert(packageManifest.outcome === "ok");
    const parserWords = mapTextToJson({ text: "{" });
    assert(parserWords.outcome === "failed");
    const fileText = createFileTextPort({
      eslintPackage: ESLINT_9,
      packageManifest: { outcome: "ok", value: "{" },
      rootConfig: "present",
    });

    const lookup = readConfigLookup({
      fileText,
      path,
      repoRoot: repoRoot.value,
      trackedPaths: [packageManifest.value],
      declared: undefined,
    });

    expect(lookup).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "package-manifest-unparseable",
          file: "packages/app/package.json",
          detail: parserWords.error,
        },
      },
    });
  });

  it("fails as file-unreadable, naming the file, when a tracked package.json cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const packageManifest = createRepoPath("packages/app/package.json");
    assert(packageManifest.outcome === "ok");
    const fileText = createFileTextPort({
      eslintPackage: ESLINT_9,
      packageManifest: UNREAD,
      rootConfig: "present",
    });

    const lookup = readConfigLookup({
      fileText,
      path,
      repoRoot: repoRoot.value,
      trackedPaths: [packageManifest.value],
      declared: undefined,
    });

    expect(lookup).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: "packages/app/package.json", detail: "absent" },
    });
  });

  it("fails naming an earlier package.json it cannot read even when a later one selects the lookup", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const manifests = { first: "packages/a/package.json", second: "packages/b/package.json" };
    assert(areRepoPaths(manifests));
    const fileText = {
      ...createFileTextPort({
        eslintPackage: ESLINT_9,
        packageManifest: UNREAD,
        rootConfig: "present",
      }),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce(ESLINT_9)
        .mockReturnValueOnce(UNREAD)
        .mockReturnValueOnce({
          outcome: "ok",
          value: '{ "scripts": { "lint": "eslint --flag v10_config_lookup_from_file ." } }',
        }),
    };

    const lookup = readConfigLookup({
      fileText,
      path,
      repoRoot: repoRoot.value,
      trackedPaths: [manifests.first, manifests.second],
      declared: undefined,
    });

    expect(lookup).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: "packages/a/package.json", detail: "absent" },
    });
  });

  it("looks configs up nearest to each file when an earlier package.json selects it and a later one does not", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const manifests = { first: "packages/a/package.json", second: "packages/b/package.json" };
    assert(areRepoPaths(manifests));
    const fileText = {
      ...createFileTextPort({
        eslintPackage: ESLINT_9,
        packageManifest: UNREAD,
        rootConfig: "present",
      }),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce(ESLINT_9)
        .mockReturnValueOnce({
          outcome: "ok",
          value: '{ "scripts": { "lint": "eslint --flag v10_config_lookup_from_file ." } }',
        })
        .mockReturnValueOnce({ outcome: "ok", value: '{ "scripts": { "lint": "eslint ." } }' }),
    };

    const lookup = readConfigLookup({
      fileText,
      path,
      repoRoot: repoRoot.value,
      trackedPaths: [manifests.first, manifests.second],
      declared: undefined,
    });

    expect(lookup).toEqual({ outcome: "ok", value: "nearest-to-file" });
  });

  it.each([
    { declared: "nearest-to-file", eslintPackage: ESLINT_9 },
    { declared: "repository-root", eslintPackage: ESLINT_10 },
  ] as const)("lets a declared $declared win without reading anything", (answers) => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");
    const fileText = createFileTextPort({
      eslintPackage: answers.eslintPackage,
      packageManifest: { outcome: "ok", value: "{" },
      rootConfig: "present",
    });

    const lookup = readConfigLookup({
      fileText,
      path,
      repoRoot: repoRoot.value,
      trackedPaths: [packageManifest.value],
      declared: answers.declared,
    });

    expect(lookup).toEqual({ outcome: "ok", value: answers.declared });
    expect(fileText.read.mock.calls).toEqual([]);
  });
});
