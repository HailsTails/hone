import { assert, describe, expect, it, vi } from "vitest";

import type {
  FileReadResult,
  FileTextPort,
} from "../../../../../application/ports/file-system/file-text-port.ts";
import { absoluteRootOf } from "../../../../../domain/repository/absolute-root-of.ts";
import type { FilePresence } from "../../../../../domain/repository/file-presence.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { EslintConfigLookup } from "../../../../../domain/settings/eslint-config-lookup.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { configLookupDeclaring, teamConfigLookupFor } from "./config-lookup.ts";

const REPO = absoluteRootOf("/repo");

const path = createPathPort({ flavour: "posix", workingDirectory: () => "/elsewhere" });

const NEAREST = { outcome: "ok", value: { kind: "nearest-to-file" } };

const ROOT_LOOKUP = {
  outcome: "ok",
  value: { kind: "repository-root", configFile: "/repo/eslint.config.mjs" },
};

const ESLINT_9 = { outcome: "ok", value: '{ "version": "9.39.5" }' } satisfies FileReadResult;

const ESLINT_10 = { outcome: "ok", value: '{ "version": "10.11.0" }' } satisfies FileReadResult;

const UNREAD = {
  outcome: "failed",
  error: { kind: "unreadable", path: "/repo", detail: "absent" },
} satisfies FileReadResult;

const PLAIN_LINT = {
  outcome: "ok",
  value: '{ "scripts": { "lint": "eslint ." } }',
} satisfies FileReadResult;

const fileTextAnswering = (request: {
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

const lookupDeclaring = (request: {
  readonly fileText: FileTextPort;
  readonly packageManifest: RepoPath;
  readonly declared: EslintConfigLookup | undefined;
}) => {
  const lookupRequest = {
    fileText: request.fileText,
    path,
    repoRoot: REPO,
    trackedPaths: [request.packageManifest],
  };
  return teamConfigLookupFor({
    ...lookupRequest,
    settingsFile: "hone.config.json",
    lookup: configLookupDeclaring({ ...lookupRequest, declared: request.declared }),
  });
};

describe("teamConfigLookupFor", () => {
  it("names the settings file it was given when the repository root has no config for a root-only lookup", () => {
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");
    const fileText = fileTextAnswering({
      eslintPackage: ESLINT_9,
      packageManifest: UNREAD,
      rootConfig: "absent",
    });

    const declaringLookup = lookupDeclaring({
      fileText,
      packageManifest: packageManifest.value,
      declared: undefined,
    });

    expect(declaringLookup).toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail:
          "the repository root has no eslint.config.* for a root-only config lookup; add one there, or set eslintConfigLookup to nearest-to-file in hone.config.json if ESLint runs from each package",
      },
    });
  });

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
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");
    const fileText = fileTextAnswering({ ...answers, rootConfig: "present" });

    const lookup = lookupDeclaring({
      fileText,
      packageManifest: packageManifest.value,
      declared: undefined,
    });

    expect(lookup).toEqual(NEAREST);
  });

  it("looks only at the root config for ESLint 9 started without the lookup flag", () => {
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");
    const fileText = fileTextAnswering({
      eslintPackage: ESLINT_9,
      packageManifest: PLAIN_LINT,
      rootConfig: "present",
    });

    const lookup = lookupDeclaring({
      fileText,
      packageManifest: packageManifest.value,
      declared: undefined,
    });

    expect(lookup).toEqual(ROOT_LOOKUP);
    expect(fileText.read.mock.calls).toEqual([
      [{ path: "/repo/node_modules/eslint/package.json" }],
      [{ path: "/repo/package.json" }],
    ]);
    expect(fileText.exists.mock.calls).toEqual([
      [{ path: "/repo/eslint.config.js" }],
      [{ path: "/repo/eslint.config.mjs" }],
    ]);
  });

  it("fails as an unloadable team config when ESLint 9 would find no root config", () => {
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");
    const fileText = fileTextAnswering({
      eslintPackage: ESLINT_9,
      packageManifest: PLAIN_LINT,
      rootConfig: "absent",
    });

    const lookup = lookupDeclaring({
      fileText,
      packageManifest: packageManifest.value,
      declared: undefined,
    });

    expect(lookup).toMatchObject({
      outcome: "failed",
      error: { kind: "team-config-unloadable" },
    });
  });

  it("lets a declared nearest-to-file win over detecting a plain ESLint 9 run", () => {
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");
    const fileText = fileTextAnswering({
      eslintPackage: ESLINT_9,
      packageManifest: {
        outcome: "ok",
        value: '{ "scripts": { "lint": "turbo run lint" } }',
      },
      rootConfig: "present",
    });

    const declaringLookup = lookupDeclaring({
      fileText,
      packageManifest: packageManifest.value,
      declared: "nearest-to-file",
    });

    expect(declaringLookup).toEqual(NEAREST);
  });

  it("lets a declared repository-root win over detecting ESLint 10", () => {
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");
    const fileText = fileTextAnswering({
      eslintPackage: ESLINT_10,
      packageManifest: PLAIN_LINT,
      rootConfig: "present",
    });

    const declaringLookup = lookupDeclaring({
      fileText,
      packageManifest: packageManifest.value,
      declared: "repository-root",
    });

    expect(declaringLookup).toEqual(ROOT_LOOKUP);
  });
});
