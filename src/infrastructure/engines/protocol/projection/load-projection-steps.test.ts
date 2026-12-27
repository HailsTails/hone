import { assert, describe, expect, it, vi } from "vitest";

import type {
  ProjectionStepsOptions,
  ProjectionStepsRequest,
} from "../../../../application/ports/engine/projection-steps.ts";
import type { RunnerModuleOf } from "../../../../application/ports/engine/runner-location.ts";
import type { FileRemovalPort } from "../../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { mapRunnerModuleToProjectionSteps } from "./load-projection-steps.ts";

const INSTALL_ROOT = "/install";
const REPOSITORY = "/repo";

const PROJECTION = "disciplines.eslint.mjs";

const createOptions = (request: {
  readonly installRoot: AbsolutePath;
}): ProjectionStepsOptions => ({
  installRoot: request.installRoot,
  moduleExtension: ".js",
  modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
  fileText: {
    read: vi.fn<FileTextPort["read"]>(),
    write: vi.fn<FileTextPort["write"]>(),
    exists: vi.fn<FileTextPort["exists"]>(),
  },
  fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
});

const createRequest = (request: {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly projectionFile: RepoPath;
}): ProjectionStepsRequest => ({
  repoRoot: request.repoRoot,
  installRoot: request.installRoot,
  declaredConfigRoots: [],
  trackedPaths: [],
  settingsFile: "disciplines.json",
  projectionFile: request.projectionFile,
  rules: [],
});

describe("mapRunnerModuleToProjectionSteps", () => {
  it("does not load the ESLint runner module before a step runs", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>();
    const stepsOf = mapRunnerModuleToProjectionSteps({ runnerModuleOf });

    stepsOf(createOptions({ installRoot: installRoot.value }));

    expect(runnerModuleOf).not.toHaveBeenCalled();
  });

  it("loads the ESLint runner module once and builds the steps over the platform for every call", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPOSITORY);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const request = createRequest({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      projectionFile: projectionPath.value,
    });
    const options = createOptions({ installRoot: installRoot.value });
    const step = vi.fn().mockResolvedValue({ outcome: "ok", value: [] });
    const projectionSteps = vi
      .fn()
      .mockReturnValue({ readPlannedFiles: step, write: step, readNamespacePlugins: step });
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { projectionSteps } });
    const stepsOver = mapRunnerModuleToProjectionSteps({ runnerModuleOf });
    const steps = stepsOver(options);

    await steps.readPlannedFiles(request);
    await steps.readPlannedFiles(request);
    await steps.write({ ...request, offBlocks: [] });

    expect(runnerModuleOf).toHaveBeenCalledExactlyOnceWith({
      installRoot: installRoot.value,
      moduleExtension: ".js",
      modules: options.modules,
      path: options.path,
      engine: "eslint",
    });
    expect(projectionSteps).toHaveBeenCalledExactlyOnceWith({
      fileText: options.fileText,
      fileRemoval: options.fileRemoval,
      moduleExtension: ".js",
      path: options.path,
    });
  });

  it("hands each step its request and returns what it gives back", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPOSITORY);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const request = createRequest({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      projectionFile: projectionPath.value,
    });
    const writeRequest = { ...request, offBlocks: [] };
    const pluginsRequest = {
      ...request,
      file: projectionPath.value,
      requested: [{ namespace: "acme", importName: "piece0" }],
    };
    const namespacePlugins = [
      {
        namespace: "acme",
        importName: "piece0",
        imports: [
          'import piece0 from "@hailstails/hone/infrastructure/engines/eslint/claimed-type/non-null-assertions/non-null-assertions.js";',
        ],
        plugin: "piece0",
        rules: ["no-restricted-syntax"],
      },
    ];
    const readPlannedFiles = vi.fn().mockResolvedValue({ outcome: "ok", value: [PROJECTION] });
    const write = vi
      .fn()
      .mockResolvedValue({ outcome: "ok", value: [{ path: PROJECTION, effect: "unchanged" }] });
    const readNamespacePlugins = vi
      .fn()
      .mockResolvedValue({ outcome: "ok", value: namespacePlugins });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        projectionSteps: vi.fn().mockReturnValue({ readPlannedFiles, write, readNamespacePlugins }),
      },
    });
    const stepsOver = mapRunnerModuleToProjectionSteps({ runnerModuleOf });
    const steps = stepsOver(createOptions({ installRoot: installRoot.value }));

    const planned = await steps.readPlannedFiles(request);
    const written = await steps.write(writeRequest);
    const plugins = await steps.readNamespacePlugins(pluginsRequest);

    expect({ planned, written, plugins }).toEqual({
      planned: { outcome: "ok", value: [PROJECTION] },
      written: { outcome: "ok", value: [{ path: PROJECTION, effect: "unchanged" }] },
      plugins: { outcome: "ok", value: namespacePlugins },
    });
    expect(readPlannedFiles).toHaveBeenCalledExactlyOnceWith(request);
    expect(write).toHaveBeenCalledExactlyOnceWith(writeRequest);
    expect(readNamespacePlugins).toHaveBeenCalledExactlyOnceWith(pluginsRequest);
  });

  it("gives an unavailable ESLint as the step's failure, as the runner loader names it", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPOSITORY);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const request = createRequest({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      projectionFile: projectionPath.value,
    });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          {
            kind: "toolchain-unavailable",
            peers: [
              {
                packageName: "eslint",
                peer: "optional",
                supported: "^10.15.0",
                found: { state: "not-installed" },
              },
            ],
          },
        ],
      },
    });
    const stepsOver = mapRunnerModuleToProjectionSteps({ runnerModuleOf });
    const steps = stepsOver(createOptions({ installRoot: installRoot.value }));

    const planned = steps.readPlannedFiles(request);

    await expect(planned).resolves.toEqual({
      outcome: "failed",
      error: [
        {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "eslint",
              peer: "optional",
              supported: "^10.15.0",
              found: { state: "not-installed" },
            },
          ],
        },
      ],
    });
  });

  it("gives an unloadable runner module as invalid runner output", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPOSITORY);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const request = createRequest({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      projectionFile: projectionPath.value,
    });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "failed",
      error: { kind: "module-unloadable", path: "/install/runner.js", detail: "cannot be read" },
    });
    const stepsOver = mapRunnerModuleToProjectionSteps({ runnerModuleOf });
    const steps = stepsOver(createOptions({ installRoot: installRoot.value }));

    const planned = await steps.readPlannedFiles(request);

    expect(planned).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "runner-invalid-output",
          detail: {
            kind: "module-unloadable",
            path: "/install/runner.js",
            detail: "cannot be read",
          },
        },
      ],
    });
  });

  it("rejects a runner module without projection steps at the engine boundary", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPOSITORY);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const request = createRequest({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      projectionFile: projectionPath.value,
    });
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { namedChecksRunner: {} } });
    const stepsOver = mapRunnerModuleToProjectionSteps({ runnerModuleOf });
    const steps = stepsOver(createOptions({ installRoot: installRoot.value }));

    const planned = await steps.readPlannedFiles(request);

    expect(planned).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "runner-invalid-output",
          detail: {
            kind: "module-refused",
            fields: [
              { kind: "field-refused", path: ["projectionSteps"], refusal: { kind: "missing" } },
            ],
          },
        },
      ],
    });
  });

  it("rejects projection steps that offer no write at the engine boundary", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPOSITORY);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const request = createRequest({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      projectionFile: projectionPath.value,
    });
    const projectionSteps = vi
      .fn()
      .mockReturnValue({ readPlannedFiles: vi.fn(), readNamespacePlugins: vi.fn() });
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { projectionSteps } });
    const stepsOver = mapRunnerModuleToProjectionSteps({ runnerModuleOf });
    const steps = stepsOver(createOptions({ installRoot: installRoot.value }));

    const planned = await steps.readPlannedFiles(request);

    expect(planned).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "runner-invalid-output",
          detail: {
            kind: "output-refused",
            fields: [{ kind: "field-refused", path: ["write"], refusal: { kind: "missing" } }],
          },
        },
      ],
    });
  });

  it("rejects a step result that is not the step's result at the engine boundary", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPOSITORY);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const request = createRequest({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      projectionFile: projectionPath.value,
    });
    const readPlannedFiles = vi.fn().mockResolvedValue({ outcome: "ok", value: 7 });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        projectionSteps: vi
          .fn()
          .mockReturnValue({ readPlannedFiles, write: vi.fn(), readNamespacePlugins: vi.fn() }),
      },
    });
    const stepsOver = mapRunnerModuleToProjectionSteps({ runnerModuleOf });
    const steps = stepsOver(createOptions({ installRoot: installRoot.value }));

    const planned = await steps.readPlannedFiles(request);

    expect(planned).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "runner-invalid-output",
          detail: {
            kind: "output-refused",
            fields: [
              {
                kind: "field-refused",
                path: ["value"],
                refusal: { kind: "wrong-type", type: "array" },
              },
            ],
          },
        },
      ],
    });
  });

  it("rejects a write that is not the step's result at the engine boundary", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPOSITORY);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const request = createRequest({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      projectionFile: projectionPath.value,
    });
    const write = vi.fn().mockResolvedValue({ outcome: "ok", value: 7 });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        projectionSteps: vi.fn().mockReturnValue({
          readPlannedFiles: vi.fn(),
          write,
          readNamespacePlugins: vi.fn(),
        }),
      },
    });
    const stepsOver = mapRunnerModuleToProjectionSteps({ runnerModuleOf });
    const steps = stepsOver(createOptions({ installRoot: installRoot.value }));

    const returned = await steps.write({ ...request, offBlocks: [] });

    expect(returned).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "runner-invalid-output",
          detail: {
            kind: "output-refused",
            fields: [
              {
                kind: "field-refused",
                path: ["value"],
                refusal: { kind: "wrong-type", type: "array" },
              },
            ],
          },
        },
      ],
    });
  });

  it("rejects a namespace plugin read that is not the step's result at the engine boundary", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPOSITORY);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const request = createRequest({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      projectionFile: projectionPath.value,
    });
    const readNamespacePlugins = vi.fn().mockResolvedValue({ outcome: "ok", value: 7 });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        projectionSteps: vi.fn().mockReturnValue({
          readPlannedFiles: vi.fn(),
          write: vi.fn(),
          readNamespacePlugins,
        }),
      },
    });
    const stepsOver = mapRunnerModuleToProjectionSteps({ runnerModuleOf });
    const steps = stepsOver(createOptions({ installRoot: installRoot.value }));

    const returned = await steps.readNamespacePlugins({
      ...request,
      file: projectionPath.value,
      requested: [],
    });

    expect(returned).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "runner-invalid-output",
          detail: {
            kind: "output-refused",
            fields: [
              {
                kind: "field-refused",
                path: ["value"],
                refusal: { kind: "wrong-type", type: "array" },
              },
            ],
          },
        },
      ],
    });
  });

  it("gives a step that throws as a rejected call", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPOSITORY);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const request = createRequest({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      projectionFile: projectionPath.value,
    });
    const readPlannedFiles = vi.fn().mockRejectedValue(new Error("the plan fell over"));
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        projectionSteps: vi
          .fn()
          .mockReturnValue({ readPlannedFiles, write: vi.fn(), readNamespacePlugins: vi.fn() }),
      },
    });
    const stepsOver = mapRunnerModuleToProjectionSteps({ runnerModuleOf });
    const steps = stepsOver(createOptions({ installRoot: installRoot.value }));

    const planned = await steps.readPlannedFiles(request);

    expect(planned).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "runner-invalid-output",
          detail: { kind: "call-threw", detail: "the plan fell over" },
        },
      ],
    });
  });
});
