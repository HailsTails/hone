import { assert, describe, expect, it, vi } from "vitest";

import type { RunRequest } from "../../../../application/ports/engine/runner-module.ts";
import type { EntryKindPort } from "../../../../application/ports/file-system/entry-kind-port.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import { absolutePathSchema } from "../../../content-files/absolute-path.ts";
import { createDefaultFileRemovalPort } from "../../../node/file-system/file-removal-port.ts";
import { createDefaultFileTextPort } from "../../../node/file-system/file-text-port.ts";
import type { PackageLocationPort } from "../../../node/modules/package-location-port.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import { loadFailureText } from "../../../printed-report/load-failures/load-failure-text.ts";
import {
  createEslintRunner,
  ESLINT_PROJECTED_KINDS,
} from "../../eslint/runner/embedded-runner/create-eslint-runner.ts";
import { createEslintProjectionFiles } from "../../eslint/runner/projection/projection-kinds.ts";
import { createEslintPort } from "../../eslint/runner/toolchain/eslint-instance.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
} from "../../eslint/runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../../eslint/runner/toolchain/reused-rule-sources.ts";
import { createWalkerRunner } from "../../walker/runner/create-walker-runner.ts";
import { defaultTypeScriptModules } from "../../walker/runner/toolchain/typescript-parse.ts";
import { loadParsePort } from "../../walker/runner/toolchain/typescript-toolchain.ts";
import type { EmbeddedRunRequest } from "../embedded/embedded-runner-module-schema.ts";
import {
  toolchainBoundEmbeddedRunner,
  toolchainBoundNamedChecksRunner,
} from "./toolchain-bound-runner.ts";

const INSTALL_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../../../../..`);

const ESLINT = "eslint" as const;

const AUDIT = "walker" as const;

const REPO = "/repository";

const ABSENT_ENTRY_KIND: EntryKindPort = { kindOf: () => "absent" };

const DEVELOPMENT_ESLINT_MODULES = defaultEslintToolchainPeers({
  installRoot: INSTALL_ROOT,
  installForm: "source",
}).modules;

const RUN = {
  installRoot: INSTALL_ROOT,
  files: [],
  trackedPaths: [],
  clauses: [],
} satisfies Omit<RunRequest, "repoRoot">;

const EMBEDDED_RUN = {
  ...RUN,
  declaredConfigRoots: [],
  records: [],
} satisfies Omit<EmbeddedRunRequest, "repoRoot">;

const fileText = createDefaultFileTextPort({});

const path = createDefaultPathPort({});

const TYPESCRIPT_NOT_INSTALLED: NodeJS.ErrnoException = new Error(
  "Cannot find package 'typescript' imported from /install/x.ts",
);
TYPESCRIPT_NOT_INSTALLED.code = "ERR_MODULE_NOT_FOUND";

const ESLINT_NOT_INSTALLED: NodeJS.ErrnoException = new Error(
  "Cannot find package 'eslint' imported from /install/x.ts",
);
ESLINT_NOT_INSTALLED.code = "ERR_MODULE_NOT_FOUND";

const pieceLoads = (): ModuleLoaderPort => ({
  load: vi.fn<ModuleLoaderPort["load"]>(),
});

const unresolvedFirst = (request: { readonly notInstalled: Error }): PackageLocationPort => ({
  installRoot: INSTALL_ROOT,
  installForm: "package",
  locate: vi
    .fn<PackageLocationPort["locate"]>()
    .mockThrowOnce(request.notInstalled)
    .mockReturnValue({ outcome: "ok", value: "/repository/node_modules/peer/index.js" }),
});

const SHADOWED_ESLINT_LOCATION = absolutePathSchema.parse(
  `${INSTALL_ROOT}/node_modules/eslint/lib/api.js`,
);

const shadowedEslint: PackageLocationPort = {
  installRoot: INSTALL_ROOT,
  installForm: "package",
  locate: ({ packageName }) => ({
    outcome: "ok",
    value: `${INSTALL_ROOT}/node_modules/${packageName}/lib/api.js`,
  }),
};

const createLocatingEslintRunner = (request: {
  readonly pieces: ModuleLoaderPort;
  readonly location: PackageLocationPort;
  readonly projectionFile: RepoPath;
}) =>
  toolchainBoundEmbeddedRunner({
    toolchain: loadEslintToolchain({
      peers: { modules: DEVELOPMENT_ESLINT_MODULES, location: request.location },
    }),
    projectedKinds: ESLINT_PROJECTED_KINDS,
    runnerOf: (toolchain) =>
      createEslintRunner({
        projectionFile: request.projectionFile,
        fileText,
        fileRemoval: createDefaultFileRemovalPort({}),
        modules: request.pieces,
        path,
        eslint: createEslintPort({
          toolchain,
          reusedRuleSources: createReusedRuleSourcesPort({
            modules: DEVELOPMENT_ESLINT_MODULES,
            location: request.location,
          }),
        }),
        moduleExtension: ".ts",
      }),
  });

const auditRunnerWithoutTypescript = (request: { readonly pieces: ModuleLoaderPort }) =>
  toolchainBoundNamedChecksRunner({
    fileScope: "tracked",
    projectedKinds: [],
    toolchain: loadParsePort({
      peers: {
        modules: defaultTypeScriptModules,
        location: unresolvedFirst({ notInstalled: TYPESCRIPT_NOT_INSTALLED }),
      },
    }),
    runnerOf: (parse) =>
      createWalkerRunner({
        fileText,
        modules: request.pieces,
        path,
        parse,
        entryKind: ABSENT_ENTRY_KIND,
      }),
  });

describe("a run whose adopter has not installed a toolchain peer the selected mechanism needs", () => {
  it("fails the ESLint mechanism as toolchain-unavailable naming eslint and its supported range, before loading any piece", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const pieces = pieceLoads();

    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");

    const ran = await createLocatingEslintRunner({
      pieces,
      location: unresolvedFirst({ notInstalled: ESLINT_NOT_INSTALLED }),
      projectionFile: projectionFiles.value.versionOne,
    }).run({ ...EMBEDDED_RUN, repoRoot: repoRoot.value });

    expect({ ran, pieceLoads: vi.mocked(pieces.load).mock.calls }).toEqual({
      ran: {
        outcome: "failed",
        error: {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "eslint",
              peer: "optional",
              supported: "^9.39.5 || ^10.15.0",
              found: "not installed",
            },
          ],
        },
      },
      pieceLoads: [],
    });
  });

  it("prints that failure as one load-failure line telling the adopter what to add, never a stack trace", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");

    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");

    const ran = await createLocatingEslintRunner({
      pieces: pieceLoads(),
      location: unresolvedFirst({ notInstalled: ESLINT_NOT_INSTALLED }),
      projectionFile: projectionFiles.value.versionOne,
    }).run({ ...EMBEDDED_RUN, repoRoot: repoRoot.value });
    assert(ran.outcome === "failed", "the run fails to load");

    const text = loadFailureText({
      failure: { kind: "runner-failed", mechanism: ESLINT, failure: ran.error },
    });

    expect(text).toBe(
      "load failure: runner-failed eslint toolchain-unavailable eslint found not installed, supported ^9.39.5 || ^10.15.0: add a supported version to the devDependencies of the repository root\n",
    );
  });

  it("fails the audit mechanism as toolchain-unavailable naming typescript, before loading any piece", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const pieces = pieceLoads();

    const ran = await auditRunnerWithoutTypescript({ pieces }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      bindings: [],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      generated: [],
      fixtures: [],
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      uncheckedPaths: [],
    });

    expect({ ran, pieceLoads: vi.mocked(pieces.load).mock.calls }).toEqual({
      ran: {
        outcome: "failed",
        error: {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "typescript",
              peer: "required",
              supported: ">=4.8.4 <7.0.0",
              found: "not installed",
            },
          ],
        },
      },
      pieceLoads: [],
    });
  });

  it("fails the ESLint mechanism as toolchain-shadowed when eslint resolves from inside the core install", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const pieces = pieceLoads();

    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");

    const ran = await createLocatingEslintRunner({
      pieces,
      location: shadowedEslint,
      projectionFile: projectionFiles.value.versionOne,
    }).run({
      ...EMBEDDED_RUN,
      repoRoot: repoRoot.value,
    });
    assert(ran.outcome === "failed", "the run fails to load");
    expect({ failure: ran.error, pieceLoads: vi.mocked(pieces.load).mock.calls }).toEqual({
      failure: {
        kind: "toolchain-shadowed",
        packageName: "eslint",
        location: SHADOWED_ESLINT_LOCATION,
        installRoot: INSTALL_ROOT,
      },
      pieceLoads: [],
    });
  });
});

describe("a run whose adopter's install is missing the required peer typescript", () => {
  it("prints a missing typescript as an incomplete install, since typescript is a required peer", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");

    const ran = await auditRunnerWithoutTypescript({ pieces: pieceLoads() }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      bindings: [],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      generated: [],
      fixtures: [],
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      uncheckedPaths: [],
    });
    assert(ran.outcome === "failed", "the TypeScript toolchain fails to load");

    const text = loadFailureText({
      failure: { kind: "runner-failed", mechanism: AUDIT, failure: ran.error },
    });

    expect(text).toBe(
      "load failure: runner-failed walker toolchain-unavailable typescript found not installed, supported >=4.8.4 <7.0.0: typescript is a required peer of @hailstails/hone, so this install is incomplete; add a supported version to the devDependencies of the repository root and reinstall\n",
    );
  });
});
