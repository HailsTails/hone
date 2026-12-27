import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEslintRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { EntryKindPort } from "../../../../application/ports/file-system/entry-kind-port.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import { VENDORED_CHANGES_WITHOUT_BASE } from "../../../../domain/repository/vendored-changes.ts";
import { absolutePathSchema } from "../../../content-files/absolute-path.ts";
import { createDefaultFileRemovalPort } from "../../../node/file-system/file-removal-port.ts";
import { createDefaultFileTextPort } from "../../../node/file-system/file-text-port.ts";
import type { PackageLocationPort } from "../../../node/modules/package-location-port.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import { mapLoadFailureToText } from "../../../printed-report/load-failures/load-failure-text.ts";
import { createEslintRunnerModule } from "../../eslint/runner/eslint-runner-module.ts";
import { createEslintProjectionFiles } from "../../eslint/runner/projection/projection-kinds.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
} from "../../eslint/runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../../eslint/runner/toolchain/reused-rule-sources.ts";
import { createWalkerRunner } from "../../walker/runner/create-walker-runner.ts";
import { defaultTypeScriptModules } from "../../walker/runner/toolchain/typescript-parse.ts";
import { loadParsePort } from "../../walker/runner/toolchain/typescript-toolchain.ts";
import { toolchainBoundNamedChecksRunner } from "./toolchain-bound-runner.ts";

const INSTALL_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../../../../..`);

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
} satisfies Pick<NamedEslintRunRequest, "installRoot" | "files" | "trackedPaths">;

const ESLINT_RUN = {
  ...RUN,
  bindings: [],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  projectionKind: "mjs",
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  layers: [],
  generated: [],
  fixtures: [],
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  uncheckedPaths: [],
} satisfies Omit<NamedEslintRunRequest, "repoRoot">;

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

const createLocatingEslintRunner = (request: {
  readonly pieces: ModuleLoaderPort;
  readonly location: PackageLocationPort;
}) => {
  const peers = { modules: DEVELOPMENT_ESLINT_MODULES, location: request.location };
  return createEslintRunnerModule({
    toolchain: loadEslintToolchain({ peers }),
    reusedRuleSources: createReusedRuleSourcesPort(peers),
    platform: {
      fileText,
      fileRemoval: createDefaultFileRemovalPort({}),
      modules: request.pieces,
      path,
      moduleExtension: ".ts",
    },
    projectionFiles: createEslintProjectionFiles(),
  }).namedChecksRunner;
};

const createWalkerRunnerWithoutTypescript = (request: { readonly pieces: ModuleLoaderPort }) =>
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

describe("a run whose adopter has not installed a toolchain peer the selected engine needs", () => {
  it("fails the ESLint engine as toolchain-unavailable naming eslint and its supported range, before loading any piece", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const pieces = pieceLoads();

    const ran = await createLocatingEslintRunner({
      pieces,
      location: unresolvedFirst({ notInstalled: ESLINT_NOT_INSTALLED }),
    }).run({ ...ESLINT_RUN, repoRoot: repoRoot.value });

    const loadedPieces = vi.mocked(pieces.load).mock.calls;

    expect({ ran, pieceLoads: loadedPieces }).toEqual({
      ran: {
        outcome: "failed",
        error: [
          {
            kind: "toolchain-unavailable",
            peers: [
              {
                packageName: "eslint",
                peer: "optional",
                supported: "^9.39.5 || ^10.15.0",
                found: { state: "not-installed" },
              },
            ],
          },
        ],
      },
      pieceLoads: [],
    });
  });

  it("prints that failure as one load-failure line telling the adopter what to add, never a stack trace", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");

    const ran = await createLocatingEslintRunner({
      pieces: pieceLoads(),
      location: unresolvedFirst({ notInstalled: ESLINT_NOT_INSTALLED }),
    }).run({ ...ESLINT_RUN, repoRoot: repoRoot.value });
    assert(ran.outcome === "failed", "the run fails to load");

    const text = mapLoadFailureToText({
      failure: { kind: "engine-failed", engine: "eslint", failures: ran.error },
    });

    expect(text).toBe(
      "load failure: runner-failed eslint toolchain-unavailable eslint found not installed, supported ^9.39.5 || ^10.15.0: add a supported version to the devDependencies of the repository root\n",
    );
  });

  it("fails the walker engine as toolchain-unavailable naming typescript, before loading any piece", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const pieces = pieceLoads();

    const ran = await createWalkerRunnerWithoutTypescript({ pieces }).run({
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
      readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
      uncheckedPaths: [],
    });

    const loadedPieces = vi.mocked(pieces.load).mock.calls;

    expect({ ran, pieceLoads: loadedPieces }).toEqual({
      ran: {
        outcome: "failed",
        error: [
          {
            kind: "toolchain-unavailable",
            peers: [
              {
                packageName: "typescript",
                peer: "required",
                supported: ">=4.8.4 <7.0.0",
                found: { state: "not-installed" },
              },
            ],
          },
        ],
      },
      pieceLoads: [],
    });
  });

  it("fails the ESLint engine as toolchain-shadowed when eslint resolves from inside the core install", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const pieces = pieceLoads();
    const shadowedLocation = absolutePathSchema.parse(
      `${INSTALL_ROOT}/node_modules/eslint/lib/api.js`,
    );
    const shadowedEslint: PackageLocationPort = {
      installRoot: INSTALL_ROOT,
      installForm: "package",
      locate: vi
        .fn<PackageLocationPort["locate"]>()
        .mockReturnValue({ outcome: "ok", value: shadowedLocation }),
    };

    const ran = await createLocatingEslintRunner({
      pieces,
      location: shadowedEslint,
    }).run({
      ...ESLINT_RUN,
      repoRoot: repoRoot.value,
    });
    assert(ran.outcome === "failed", "the run fails to load");
    const loadedPieces = vi.mocked(pieces.load).mock.calls;

    expect({ failure: ran.error, pieceLoads: loadedPieces }).toEqual({
      failure: [
        {
          kind: "toolchain-shadowed",
          packageName: "eslint",
          location: shadowedLocation,
          installRoot: INSTALL_ROOT,
        },
        {
          kind: "toolchain-shadowed",
          packageName: "@typescript-eslint/parser",
          location: shadowedLocation,
          installRoot: INSTALL_ROOT,
        },
      ],
      pieceLoads: [],
    });
  });
});

describe("a run whose adopter's install is missing the required peer typescript", () => {
  it("prints a missing typescript as an incomplete install, since typescript is a required peer", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");

    const ran = await createWalkerRunnerWithoutTypescript({ pieces: pieceLoads() }).run({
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
      readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
      uncheckedPaths: [],
    });
    assert(ran.outcome === "failed", "the TypeScript toolchain fails to load");

    const text = mapLoadFailureToText({
      failure: { kind: "engine-failed", engine: "walker", failures: ran.error },
    });

    expect(text).toBe(
      "load failure: runner-failed walker toolchain-unavailable typescript found not installed, supported >=4.8.4 <7.0.0: typescript is a required peer of @hailstails/hone, so this install is incomplete; add a supported version to the devDependencies of the repository root and reinstall\n",
    );
  });
});
