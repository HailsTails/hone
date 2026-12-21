import { describe, expect, it, vi } from "vitest";

import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { EntryDisposition } from "../../install-proof/install-proof-plan.ts";
import type { CopiedEntry } from "../../install-proof/install-proof-ports.ts";
import type { BundlerPort } from "./esbuild-bundler-port.ts";
import {
  createStagedBundle,
  mapEntryToStagedDisposition,
  type StagedBundlePorts,
} from "./staged-bundle.ts";

const BUNDLE = {
  outputs: [
    {
      path: "src/hone.js",
      text: "run();\n",
      entryPoint: "src/hone.ts",
      inputs: ["src/hone.ts"],
      externalImports: [],
    },
  ],
  packageRoots: [],
};

const PLAN = { entryPoints: [], command: "src/hone.js", copied: [], pieces: [], exported: [] };

describe("mapEntryToStagedDisposition", () => {
  it.each<{ readonly entry: CopiedEntry; readonly disposition: EntryDisposition }>([
    { entry: { name: "src", entryKind: "folder" }, disposition: "kept" },
    { entry: { name: "tests", entryKind: "folder" }, disposition: "left-out" },
    { entry: { name: "node_modules", entryKind: "folder" }, disposition: "left-out" },
    { entry: { name: "run-check.ts", entryKind: "file" }, disposition: "kept" },
    { entry: { name: "run-check.test.ts", entryKind: "file" }, disposition: "left-out" },
  ])("stages $entry.name as $disposition", ({ entry, disposition }) => {
    const staged = mapEntryToStagedDisposition(entry);

    expect(staged).toBe(disposition);
  });
});

describe("createStagedBundle", () => {
  it("stages core's code and the files the bundler reads in a fresh stage", async () => {
    const createStage = vi
      .fn<StagedBundlePorts["createStage"]>()
      .mockReturnValue({ outcome: "ok", value: "/tmp/stage-1" });
    const stageTree = vi
      .fn<StagedBundlePorts["stageTree"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const writeStagedSource = vi
      .fn<StagedBundlePorts["writeStagedSource"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });

    const bundled = await createStagedBundle({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        readStagedSource: () => ({ outcome: "ok", value: "{}" }),
        createStage,
        stageTree,
        writeStagedSource,
        removeStage: () => ({ outcome: "ok", value: null }),
        bundler: { bundle: () => Promise.resolve({ outcome: "ok", value: BUNDLE }) },
        packageRoot: "/pkg",
      },
      plan: PLAN,
      declared: [],
    });

    expect({
      bundled,
      stage: createStage.mock.calls,
      trees: stageTree.mock.calls,
      files: writeStagedSource.mock.calls,
    }).toEqual({
      bundled: { outcome: "ok", value: BUNDLE },
      stage: [[{ prefix: "hailstails-hone-package-stage-" }]],
      trees: [
        [
          {
            from: "/pkg/src",
            to: "/tmp/stage-1/source/src",
            disposition: mapEntryToStagedDisposition,
          },
        ],
        [
          {
            from: "/pkg/rules",
            to: "/tmp/stage-1/source/rules",
            disposition: mapEntryToStagedDisposition,
          },
        ],
      ],
      files: [
        [{ path: "/tmp/stage-1/source/package.json", text: "{}" }],
        [{ path: "/tmp/stage-1/source/tsconfig.json", text: "{}" }],
        [{ path: "/tmp/stage-1/source/tsconfig.base.json", text: "{}" }],
      ],
    });
  });

  it("bundles in the stage with each declared package external, then removes the stage", async () => {
    const bundle = vi
      .fn<BundlerPort["bundle"]>()
      .mockResolvedValue({ outcome: "ok", value: BUNDLE });
    const removeStage = vi
      .fn<StagedBundlePorts["removeStage"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const bundled = await createStagedBundle({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        readStagedSource: () => ({ outcome: "ok", value: "{}" }),
        createStage: () => ({ outcome: "ok", value: "/tmp/stage-1" }),
        stageTree: () => ({ outcome: "ok", value: null }),
        writeStagedSource: () => ({ outcome: "ok", value: undefined }),
        removeStage,
        bundler: { bundle },
        packageRoot: "/pkg",
      },
      plan: { ...PLAN, entryPoints: ["src/hone.ts"] },
      declared: ["zod"],
    });

    expect({ bundled, bundles: bundle.mock.calls, removed: removeStage.mock.calls }).toEqual({
      bundled: { outcome: "ok", value: BUNDLE },
      bundles: [
        [
          {
            sourceRoot: "/tmp/stage-1/source",
            entryPoints: ["src/hone.ts"],
            external: ["zod", "zod/*"],
            target: "node22.18",
          },
        ],
      ],
      removed: [[{ path: "/tmp/stage-1" }]],
    });
  });

  it("fails with the bundler's detail and still removes the stage", async () => {
    const removeStage = vi
      .fn<StagedBundlePorts["removeStage"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const bundled = await createStagedBundle({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        readStagedSource: () => ({ outcome: "ok", value: "{}" }),
        createStage: () => ({ outcome: "ok", value: "/tmp/stage-1" }),
        stageTree: () => ({ outcome: "ok", value: null }),
        writeStagedSource: () => ({ outcome: "ok", value: undefined }),
        removeStage,
        bundler: {
          bundle: () =>
            Promise.resolve({
              outcome: "failed",
              error: { kind: "bundle-failed", detail: 'Could not resolve "x"' },
            }),
        },
        packageRoot: "/pkg",
      },
      plan: PLAN,
      declared: [],
    });

    expect({ bundled, removed: removeStage.mock.calls }).toEqual({
      bundled: { outcome: "failed", error: 'FAIL: bundle: Could not resolve "x"' },
      removed: [[{ path: "/tmp/stage-1" }]],
    });
  });
});

describe("createStagedBundle's bundle checks", () => {
  it.each([
    {
      failure: "an output imports a package declared neither as a peer nor as a dependency",
      bundle: {
        outputs: [
          {
            path: "src/hone.js",
            text: "run();\n",
            entryPoint: "src/hone.ts",
            inputs: ["src/hone.ts"],
            externalImports: ["levn", "zod"],
          },
        ],
        packageRoots: [],
      },
      error:
        "FAIL: bundle: an output imports what is neither a node: builtin, a declared peer nor a declared dependency: src/hone.js imports levn",
    },
    {
      failure: "the bundle carries an installed package's code",
      bundle: {
        outputs: [
          {
            path: "src/hone.js",
            text: "run();\n",
            entryPoint: "src/hone.ts",
            inputs: ["src/hone.ts"],
            externalImports: [],
          },
        ],
        packageRoots: ["node_modules/zod"],
      },
      error:
        "FAIL: bundle: an output carries an installed package's code, which the package imports by name instead: node_modules/zod is bundled into the package",
    },
    {
      failure: "an entry's code was moved into a shared chunk",
      bundle: {
        outputs: [
          {
            path: "src/hone.js",
            text: "run();\n",
            entryPoint: "src/hone.ts",
            inputs: [],
            externalImports: [],
          },
        ],
        packageRoots: [],
      },
      error:
        "FAIL: bundle: an entry would not find the install root from its own module: src/hone.ts is not emitted with its own code at src/hone.js",
    },
  ])("fails naming the problem when $failure, and removes the stage", async ({ bundle, error }) => {
    const removeStage = vi
      .fn<StagedBundlePorts["removeStage"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const bundled = await createStagedBundle({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        readStagedSource: () => ({ outcome: "ok", value: "{}" }),
        createStage: () => ({ outcome: "ok", value: "/tmp/stage-1" }),
        stageTree: () => ({ outcome: "ok", value: null }),
        writeStagedSource: () => ({ outcome: "ok", value: undefined }),
        removeStage,
        bundler: { bundle: () => Promise.resolve({ outcome: "ok", value: bundle }) },
        packageRoot: "/pkg",
      },
      plan: { ...PLAN, entryPoints: ["src/hone.ts"] },
      declared: ["zod"],
    });

    expect({ bundled, removed: removeStage.mock.calls }).toEqual({
      bundled: { outcome: "failed", error },
      removed: [[{ path: "/tmp/stage-1" }]],
    });
  });
});

describe("createStagedBundle's failures", () => {
  it("fails naming the stage it could not create, bundling nothing", async () => {
    const bundle = vi.fn<BundlerPort["bundle"]>();

    const bundled = await createStagedBundle({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        readStagedSource: () => ({ outcome: "ok", value: "{}" }),
        createStage: () => ({
          outcome: "failed",
          error: { kind: "effect-failed", detail: "ENOSPC" },
        }),
        stageTree: () => ({ outcome: "ok", value: null }),
        writeStagedSource: () => ({ outcome: "ok", value: undefined }),
        removeStage: () => ({ outcome: "ok", value: null }),
        bundler: { bundle },
        packageRoot: "/pkg",
      },
      plan: PLAN,
      declared: [],
    });

    expect({ bundled, bundles: bundle.mock.calls }).toEqual({
      bundled: { outcome: "failed", error: "FAIL: create the bundling stage: ENOSPC" },
      bundles: [],
    });
  });

  it("fails naming the stage it could not remove after a good bundle", async () => {
    const bundled = await createStagedBundle({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        readStagedSource: () => ({ outcome: "ok", value: "{}" }),
        createStage: () => ({ outcome: "ok", value: "/tmp/stage-1" }),
        stageTree: () => ({ outcome: "ok", value: null }),
        writeStagedSource: () => ({ outcome: "ok", value: undefined }),
        removeStage: () => ({
          outcome: "failed",
          error: { kind: "effect-failed", detail: "EBUSY" },
        }),
        bundler: { bundle: () => Promise.resolve({ outcome: "ok", value: BUNDLE }) },
        packageRoot: "/pkg",
      },
      plan: PLAN,
      declared: [],
    });

    expect(bundled).toEqual({ outcome: "failed", error: "FAIL: remove /tmp/stage-1: EBUSY" });
  });

  it("fails naming the source folder it could not copy into the stage, bundling nothing and removing the stage", async () => {
    const bundle = vi.fn<BundlerPort["bundle"]>();
    const removeStage = vi
      .fn<StagedBundlePorts["removeStage"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const bundled = await createStagedBundle({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        readStagedSource: () => ({ outcome: "ok", value: "{}" }),
        createStage: () => ({ outcome: "ok", value: "/tmp/stage-1" }),
        stageTree: () => ({
          outcome: "failed",
          error: { kind: "effect-failed", detail: "EACCES" },
        }),
        writeStagedSource: () => ({ outcome: "ok", value: undefined }),
        removeStage,
        bundler: { bundle },
        packageRoot: "/pkg",
      },
      plan: PLAN,
      declared: [],
    });

    expect({ bundled, bundles: bundle.mock.calls, removed: removeStage.mock.calls }).toEqual({
      bundled: { outcome: "failed", error: "FAIL: stage /pkg/src: EACCES" },
      bundles: [],
      removed: [[{ path: "/tmp/stage-1" }]],
    });
  });

  it("fails naming the file it could not write into the stage, bundling nothing", async () => {
    const bundle = vi.fn<BundlerPort["bundle"]>();

    const bundled = await createStagedBundle({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        readStagedSource: () => ({ outcome: "ok", value: "{}" }),
        createStage: () => ({ outcome: "ok", value: "/tmp/stage-1" }),
        stageTree: () => ({ outcome: "ok", value: null }),
        writeStagedSource: () => ({
          outcome: "failed",
          error: {
            kind: "unwritable",
            path: "/tmp/stage-1/source/package.json",
            detail: "ENOSPC",
          },
        }),
        removeStage: () => ({ outcome: "ok", value: null }),
        bundler: { bundle },
        packageRoot: "/pkg",
      },
      plan: PLAN,
      declared: [],
    });

    expect({ bundled, bundles: bundle.mock.calls }).toEqual({
      bundled: { outcome: "failed", error: "FAIL: stage package.json: ENOSPC" },
      bundles: [],
    });
  });
});
