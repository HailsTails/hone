import { assert, describe, expect, it, vi } from "vitest";

import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { createImportSpecifierSitesLoader } from "./load-import-specifier-sites.ts";

const SCRATCH_TEXT = 'import "./a.ts";\n';

describe("createImportSpecifierSitesLoader", () => {
  it("loads the installed walker runner's sites reader and hands back the sites it reads", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const scratch = createRepoPath("acme/scratch.ts");
    assert(scratch.outcome === "ok");
    const readSites = vi
      .fn()
      .mockReturnValue([{ site: "literal", text: "./a.ts", start: 8, end: 14, line: 1 }]);
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        loadImportSpecifierSites: vi.fn().mockResolvedValue({ outcome: "ok", value: readSites }),
      },
    });
    const loadSites = createImportSpecifierSitesLoader({
      modules: { load },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    const loaded = await loadSites();

    assert(loaded.outcome === "ok");

    const sites = loaded.value({ file: scratch.value, text: SCRATCH_TEXT });

    expect({
      sites: sites,
      loadedFrom: load.mock.calls,
    }).toStrictEqual({
      sites: [{ site: "literal", text: "./a.ts", start: 8, end: 14, line: 1 }],
      loadedFrom: [[{ path: "/install/src/infrastructure/engines/walker/runner/runner.js" }]],
    });
  });

  it("refuses sites that do not have the site shape when they are read", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const scratch = createRepoPath("acme/scratch.ts");
    assert(scratch.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        loadImportSpecifierSites: vi.fn().mockResolvedValue({
          outcome: "ok",
          value: vi.fn().mockReturnValue([{ site: "literal", text: "./a.ts", line: 0 }]),
        }),
      },
    });
    const loadSites = createImportSpecifierSitesLoader({
      modules: { load },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    const loaded = await loadSites();

    assert(loaded.outcome === "ok");

    expect(() => loaded.value({ file: scratch.value, text: SCRATCH_TEXT })).toThrow();
  });

  it("gives the runner's failure to load TypeScript as the walker's load failure", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const failure = { kind: "runner-invalid-output", detail: "typescript could not be loaded" };
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        loadImportSpecifierSites: vi.fn().mockResolvedValue({ outcome: "failed", error: failure }),
      },
    });
    const loadSites = createImportSpecifierSitesLoader({
      modules: { load },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    const loaded = await loadSites();

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: { kind: "runner-failed", mechanism: "walker", failure },
    });
  });

  it("refuses a runner module that offers no sites reader as invalid runner output", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({ outcome: "ok", value: {} });
    const loadSites = createImportSpecifierSitesLoader({
      modules: { load },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    const loaded = await loadSites();

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "walker",
        failure: {
          kind: "runner-invalid-output",
          detail:
            "✖ Invalid input: expected function, received undefined\n  → at loadImportSpecifierSites",
        },
      },
    });
  });

  it("gives a rejected load as the walker's load failure", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>().mockRejectedValue(new Error("gone"));
    const loadSites = createImportSpecifierSitesLoader({
      modules: { load },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    const loaded = await loadSites();

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "walker",
        failure: {
          kind: "runner-invalid-output",
          detail: "the runner call threw or rejected: gone",
        },
      },
    });
  });
});
