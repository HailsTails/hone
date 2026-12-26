import { assert, describe, expect, it, vi } from "vitest";

import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type { PackageLocationPort } from "../../../../node/modules/package-location-port.ts";
import { createLoadTypedOxlint } from "./load-typed-oxlint.ts";

const INSTALL_ROOT = absolutePathSchema.parse("/repo/node_modules/hone");

const LOCATION: PackageLocationPort = {
  installRoot: INSTALL_ROOT,
  installForm: "source",
  locate: () => ({ outcome: "ok", value: "/repo/node_modules/typescript/lib/typescript.js" }),
};

describe("createLoadTypedOxlint", () => {
  it("loads no TypeScript, and observes nothing, when no check needs types", async () => {
    const load = vi.fn<ModuleLoaderPort["load"]>();
    const loadTyped = createLoadTypedOxlint({
      packageLocation: () => LOCATION,
      modules: { load },
    });

    const runTyped = await loadTyped({
      installRoot: INSTALL_ROOT,
      typeNeed: "needs-no-types",
      typedChecks: undefined,
    });

    assert(runTyped.outcome === "ok");
    const observed = runTyped.value({
      cli: "/oxlint",
      folder: INSTALL_ROOT,
      repoRoot: INSTALL_ROOT,
      rules: [],
      sources: [],
    });

    expect({ observed, loads: load.mock.calls }).toEqual({
      observed: {
        outcome: "ok",
        value: { sites: [], unread: [], withoutTypes: [], looselyTyped: [] },
      },
      loads: [],
    });
  });

  it("loads no TypeScript, and leaves every file unread, when the typed checks run elsewhere", async () => {
    const file = repoPathSchema.parse("src/value.ts");
    const load = vi.fn<ModuleLoaderPort["load"]>();
    const loadTyped = createLoadTypedOxlint({
      packageLocation: () => LOCATION,
      modules: { load },
    });

    const runTyped = await loadTyped({
      installRoot: INSTALL_ROOT,
      typeNeed: "needs-types",
      typedChecks: "elsewhere",
    });

    assert(runTyped.outcome === "ok");
    const observed = runTyped.value({
      cli: "/oxlint",
      folder: INSTALL_ROOT,
      repoRoot: INSTALL_ROOT,
      rules: [],
      sources: [{ file, fileName: "/repo/src/value.ts", source: "" }],
    });

    expect({ observed, loads: load.mock.calls }).toEqual({
      observed: {
        outcome: "ok",
        value: { sites: [], unread: [file], withoutTypes: [], looselyTyped: [] },
      },
      loads: [],
    });
  });

  it.each(["this-run", undefined] as const)(
    "fails naming TypeScript when a check needs types, TypeScript cannot be loaded and typed checks are left to %s",
    async (typedChecks) => {
      const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
        outcome: "failed",
        error: { kind: "module-unloadable", path: "/typescript.js", detail: "Unexpected token" },
      });
      const loadTyped = createLoadTypedOxlint({
        packageLocation: () => LOCATION,
        modules: { load },
      });

      const runTyped = await loadTyped({
        installRoot: INSTALL_ROOT,
        typeNeed: "needs-types",
        typedChecks,
      });

      expect(runTyped).toEqual({
        outcome: "failed",
        error: {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "typescript",
              peer: "required",
              supported: expect.any(String),
              found: { state: "unloadable", detail: "Unexpected token" },
            },
          ],
        },
      });
    },
  );
});
