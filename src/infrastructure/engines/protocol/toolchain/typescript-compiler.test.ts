import { assert, describe, expect, it } from "vitest";

import type { ModuleLoad } from "../../../../application/ports/host/module-loader-port.ts";
import type { PackageLocationPort } from "../../../node/modules/package-location-port.ts";
import { loadReadTsconfig, mapCompilerToReadTsconfig } from "./typescript-compiler.ts";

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
        options: { strict: true, noUncheckedIndexedAccess: true },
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
      optionsOff: [],
    });
  });

  it.each([
    { options: { noUncheckedIndexedAccess: true }, optionsOff: ["strictNullChecks"] },
    { options: { strict: true, noUncheckedIndexedAccess: true }, optionsOff: [] },
    { options: { strict: true }, optionsOff: ["noUncheckedIndexedAccess"] },
    {
      options: { strict: false },
      optionsOff: ["strictNullChecks", "noUncheckedIndexedAccess"],
    },
    {
      options: { strict: false, strictNullChecks: true, noUncheckedIndexedAccess: true },
      optionsOff: [],
    },
    {
      options: { strict: true, strictNullChecks: false, noUncheckedIndexedAccess: true },
      optionsOff: ["strictNullChecks"],
    },
  ])("names $optionsOff as off under $options", async ({ options, optionsOff }) => {
    const compiler = {
      version: "6.0.3",
      sys: {},
      getParsedCommandLineOfConfigFile: () => ({ fileNames: [], options }),
      resolveProjectReferencePath: ({ path }: { readonly path: string }) => path,
    };
    const load = (): Promise<ModuleLoad> =>
      Promise.resolve({ outcome: "ok", value: { default: compiler } });
    const readTsconfig = await loadReadTsconfig({ location: LOCATION, modules: { load } });
    assert(readTsconfig.outcome === "ok");

    const tsconfig = readTsconfig.value({ path: "/repo/tsconfig.json" });

    expect(tsconfig).toEqual({ files: new Set(), references: [], optionsOff });
  });

  it("asks TypeScript whether an unset strictNullChecks is on, since its default changed", async () => {
    const compiler = {
      version: "6.0.3",
      sys: {},
      getParsedCommandLineOfConfigFile: () => ({
        fileNames: [],
        options: { noUncheckedIndexedAccess: true },
      }),
      resolveProjectReferencePath: ({ path }: { readonly path: string }) => path,
      getStrictOptionValue: () => true,
    };
    const load = (): Promise<ModuleLoad> =>
      Promise.resolve({ outcome: "ok", value: { default: compiler } });
    const readTsconfig = await loadReadTsconfig({ location: LOCATION, modules: { load } });
    assert(readTsconfig.outcome === "ok");

    const tsconfig = readTsconfig.value({ path: "/repo/tsconfig.json" });

    expect(tsconfig).toEqual({ files: new Set(), references: [], optionsOff: [] });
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

describe("mapCompilerToReadTsconfig", () => {
  it("reads a tsconfig through a compiler that is already loaded", () => {
    const readTsconfig = mapCompilerToReadTsconfig({
      version: "6.0.3",
      sys: {},
      getParsedCommandLineOfConfigFile: () => ({
        fileNames: ["/repo/src/a.ts"],
        options: { strict: true, noUncheckedIndexedAccess: true },
      }),
      resolveProjectReferencePath: ({ path }: { readonly path: string }) => path,
    });

    const tsconfig = readTsconfig({ path: "/repo/tsconfig.json" });

    expect(tsconfig).toEqual({
      files: new Set(["/repo/src/a.ts"]),
      references: [],
      optionsOff: [],
    });
  });
});
