import { assert, describe, expect, it, vi } from "vitest";

import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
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

    const runTyped = await loadTyped({ installRoot: INSTALL_ROOT, typeNeed: "needs-no-types" });

    assert(runTyped.outcome === "ok");
    const observed = runTyped.value({
      cli: "/oxlint",
      folder: INSTALL_ROOT,
      repoRoot: INSTALL_ROOT,
      rules: [],
      sources: [],
    });

    expect({ observed, loads: load.mock.calls }).toEqual({
      observed: { outcome: "ok", value: { sites: [], unread: [], withoutTypes: [] } },
      loads: [],
    });
  });

  it("fails naming TypeScript when a check needs types and TypeScript cannot be loaded", async () => {
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "failed",
      error: { kind: "module-unloadable", path: "/typescript.js", detail: "Unexpected token" },
    });
    const loadTyped = createLoadTypedOxlint({
      packageLocation: () => LOCATION,
      modules: { load },
    });

    const runTyped = await loadTyped({ installRoot: INSTALL_ROOT, typeNeed: "needs-types" });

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
  });
});
