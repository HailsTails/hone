import { assert, describe, expect, it } from "vitest";

import type { ModuleLoad } from "../../../../../application/ports/host/module-loader-port.ts";
import type { PackageLocationPort } from "../../../../node/modules/package-location-port.ts";
import { loadReadTsconfig } from "./typescript-compiler.ts";

const LOCATION: PackageLocationPort = {
  installRoot: "/repo/node_modules/hone",
  installForm: "source",
  locate: () => ({ outcome: "ok", value: "/repo/node_modules/typescript/lib/typescript.js" }),
};

describe("loadReadTsconfig", () => {
  it("reads the files a tsconfig covers and the configs its references resolve to", async () => {
    const compiler = {
      version: "6.0.3",
      sys: {},
      getParsedCommandLineOfConfigFile: () => ({
        fileNames: ["/repo/src/a.ts"],
        projectReferences: [{ path: "/repo/packages/web" }],
      }),
      resolveProjectReferencePath: ({ path }: { readonly path: string }) => `${path}/tsconfig.json`,
    };
    const load = (): Promise<ModuleLoad> =>
      Promise.resolve({ outcome: "ok", value: { default: compiler } });
    const readTsconfig = await loadReadTsconfig({ location: LOCATION, modules: { load } });
    assert(readTsconfig.outcome === "ok");

    const tsconfig = readTsconfig.value({ path: "/repo/tsconfig.json" });

    expect(tsconfig).toEqual({
      files: new Set(["/repo/src/a.ts"]),
      references: ["/repo/packages/web/tsconfig.json"],
    });
  });

  it("reads nothing where TypeScript finds no tsconfig", async () => {
    const compiler = {
      version: "6.0.3",
      sys: {},
      getParsedCommandLineOfConfigFile: () => undefined,
      resolveProjectReferencePath: ({ path }: { readonly path: string }) => path,
    };
    const load = (): Promise<ModuleLoad> =>
      Promise.resolve({ outcome: "ok", value: { default: compiler } });
    const readTsconfig = await loadReadTsconfig({ location: LOCATION, modules: { load } });
    assert(readTsconfig.outcome === "ok");

    const tsconfig = readTsconfig.value({ path: "/repo/tsconfig.json" });

    expect(tsconfig).toBeUndefined();
  });

  it("names a TypeScript that has no compiler API as unavailable", async () => {
    const load = (): Promise<ModuleLoad> =>
      Promise.resolve({ outcome: "ok", value: { default: { version: "7.0.2" } } });

    const readTsconfig = await loadReadTsconfig({ location: LOCATION, modules: { load } });

    expect(readTsconfig).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "typescript",
            peer: "required",
            supported: expect.any(String),
            found: { state: "unloadable", detail: expect.any(String) },
          },
        ],
      },
    });
  });
});
