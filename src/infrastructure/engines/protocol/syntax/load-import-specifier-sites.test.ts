import { assert, describe, expect, it, vi } from "vitest";

import type { RunnerModuleOf } from "../../../../application/ports/engine/runner-location.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { createImportSpecifierSitesLoader } from "./load-import-specifier-sites.ts";

const SCRATCH_TEXT = 'import "./a.ts";\n';

const POSIX_PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

describe("createImportSpecifierSitesLoader", () => {
  it("loads the walker runner module at the install root and hands back the literal and computed sites its reader reads", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const scratch = createRepoPath("acme/scratch.ts");
    assert(scratch.outcome === "ok");
    const modules: ModuleLoaderPort = { load: vi.fn<ModuleLoaderPort["load"]>() };
    const readSites = vi.fn().mockReturnValue([
      { site: "literal", text: "./a.ts", start: 8, end: 14, line: 1 },
      { site: "computed", text: "name", line: 2 },
    ]);
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        loadImportSpecifierSites: vi.fn().mockResolvedValue({ outcome: "ok", value: readSites }),
      },
    });
    const loadSites = createImportSpecifierSitesLoader({
      runnerModuleOf,
      location: {
        mechanism: "walker",
        modules,
        path: POSIX_PATH,
        installRoot: installRoot.value,
        moduleExtension: ".js",
      },
    });
    const loaded = await loadSites();
    assert(loaded.outcome === "ok");

    const sites = loaded.value({ file: scratch.value, text: SCRATCH_TEXT });

    expect(sites).toStrictEqual({
      outcome: "ok",
      value: [
        { site: "literal", text: "./a.ts", start: 8, end: 14, line: 1 },
        { site: "computed", text: "name", line: 2 },
      ],
    });
    expect(runnerModuleOf).toHaveBeenCalledExactlyOnceWith({
      modules,
      path: POSIX_PATH,
      installRoot: installRoot.value,
      moduleExtension: ".js",
      mechanism: "walker",
    });
    expect(readSites).toHaveBeenCalledExactlyOnceWith({ file: scratch.value, text: SCRATCH_TEXT });
  });

  it("gives sites that do not have the site shape as invalid output of the located runner when they are read", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const scratch = createRepoPath("acme/scratch.ts");
    assert(scratch.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        loadImportSpecifierSites: vi.fn().mockResolvedValue({
          outcome: "ok",
          value: vi.fn().mockReturnValue([{ site: "literal", text: "./a.ts", line: 0 }]),
        }),
      },
    });
    const loadSites = createImportSpecifierSitesLoader({
      runnerModuleOf,
      location: {
        mechanism: "oxlint",
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        path: POSIX_PATH,
        installRoot: installRoot.value,
        moduleExtension: ".js",
      },
    });
    const loaded = await loadSites();
    assert(loaded.outcome === "ok");

    const sites = loaded.value({ file: scratch.value, text: SCRATCH_TEXT });

    expect(sites).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "oxlint",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: {
              kind: "output-refused",
              fields: [
                { kind: "field-refused", path: [0, "start"], refusal: { kind: "missing" } },
                { kind: "field-refused", path: [0, "end"], refusal: { kind: "missing" } },
                {
                  kind: "field-refused",
                  path: [0, "line"],
                  refusal: { kind: "number-too-small", minimum: 1 },
                },
              ],
            },
          },
        ],
      },
    });
  });

  it("gives the runner's failure to load TypeScript as the walker's load failure", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const failure = {
      kind: "runner-invalid-output",
      detail: { kind: "call-threw", detail: "typescript could not be loaded" },
    };
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        loadImportSpecifierSites: vi
          .fn()
          .mockResolvedValue({ outcome: "failed", error: [failure] }),
      },
    });
    const loadSites = createImportSpecifierSitesLoader({
      runnerModuleOf,
      location: {
        mechanism: "walker",
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        path: POSIX_PATH,
        installRoot: installRoot.value,
        moduleExtension: ".js",
      },
    });

    const loaded = await loadSites();

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: { kind: "runner-failed", mechanism: "walker", failures: [failure] },
    });
  });

  it("gives a reader load that is not a runner result as invalid walker output", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: { loadImportSpecifierSites: vi.fn().mockResolvedValue({ outcome: "ok" }) },
    });
    const loadSites = createImportSpecifierSitesLoader({
      runnerModuleOf,
      location: {
        mechanism: "walker",
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        path: POSIX_PATH,
        installRoot: installRoot.value,
        moduleExtension: ".js",
      },
    });

    const loaded = await loadSites();

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "walker",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: {
              kind: "output-refused",
              fields: [{ kind: "field-refused", path: ["value"], refusal: { kind: "missing" } }],
            },
          },
        ],
      },
    });
  });

  it("refuses a runner module that offers no sites reader as an invalid runner", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({ outcome: "ok", value: {} });
    const loadSites = createImportSpecifierSitesLoader({
      runnerModuleOf,
      location: {
        mechanism: "walker",
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        path: POSIX_PATH,
        installRoot: installRoot.value,
        moduleExtension: ".js",
      },
    });

    const loaded = await loadSites();

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid",
        mechanism: "walker",
        fault: {
          kind: "module-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["loadImportSpecifierSites"],
              refusal: { kind: "missing" },
            },
          ],
        },
      },
    });
  });

  it("refuses a runner module that cannot be loaded as an invalid runner, as the engine loaders do", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "module-unloadable",
        path: "/install/runner.js",
        detail: "Cannot find module '/install/runner.js'",
      },
    });
    const loadSites = createImportSpecifierSitesLoader({
      runnerModuleOf,
      location: {
        mechanism: "walker",
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        path: POSIX_PATH,
        installRoot: installRoot.value,
        moduleExtension: ".js",
      },
    });

    const loaded = await loadSites();

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid",
        mechanism: "walker",
        fault: {
          kind: "module-unloadable",
          path: "/install/runner.js",
          detail: "Cannot find module '/install/runner.js'",
        },
      },
    });
  });

  it("gives a reader load that rejects as the walker's load failure", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: { loadImportSpecifierSites: vi.fn().mockRejectedValue(new Error("gone")) },
    });
    const loadSites = createImportSpecifierSitesLoader({
      runnerModuleOf,
      location: {
        mechanism: "walker",
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        path: POSIX_PATH,
        installRoot: installRoot.value,
        moduleExtension: ".js",
      },
    });

    const loaded = await loadSites();

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "walker",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: { kind: "call-threw", detail: "gone" },
          },
        ],
      },
    });
  });
});
