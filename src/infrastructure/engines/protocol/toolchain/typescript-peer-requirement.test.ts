import { describe, expect, it } from "vitest";

import type { ModuleLoad } from "../../../../application/ports/host/module-loader-port.ts";
import { editionSchema } from "../../../content-files/edition.ts";
import {
  createTypescriptLoader,
  createTypescriptModuleLoader,
  loadInstalledTypescript,
} from "./typescript-peer-requirement.ts";

const LOCATED = {
  outcome: "ok",
  value: "/repo/node_modules/typescript/lib/typescript.js",
} as const;

describe("createTypescriptModuleLoader", () => {
  it("gives the located typescript as the caller's schema reads it", async () => {
    const modules = {
      load: (): Promise<ModuleLoad> => Promise.resolve({ outcome: "ok", value: "6" }),
    };
    const load = createTypescriptModuleLoader({
      locate: () => LOCATED,
      modules,
      schema: editionSchema,
    });

    const loaded = await load();

    expect(loaded).toBe("6");
  });
});

describe("createTypescriptLoader", () => {
  it("reads the version of the typescript it locates", async () => {
    const modules = {
      load: (): Promise<ModuleLoad> =>
        Promise.resolve({ outcome: "ok", value: { default: { version: "7.0.2" } } }),
    };
    const load = createTypescriptLoader({ locate: () => LOCATED, modules });

    const loaded = await load();

    expect(loaded).toEqual({ default: { version: "7.0.2" } });
  });

  it("rejects with why typescript could not be located", async () => {
    const modules = { load: (): Promise<ModuleLoad> => Promise.reject(new Error("not reached")) };
    const load = createTypescriptLoader({
      locate: () => ({
        outcome: "failed",
        error: { kind: "not-a-file-url", url: "node:typescript", detail: "not a file URL" },
      }),
      modules,
    });

    const loaded = load();

    await expect(loaded).rejects.toThrow("not a file URL");
  });

  it("rejects with why the located typescript could not be loaded", async () => {
    const modules = {
      load: (): Promise<ModuleLoad> =>
        Promise.resolve({
          outcome: "failed",
          error: { kind: "module-unloadable", path: LOCATED.value, detail: "Unexpected token" },
        }),
    };
    const load = createTypescriptLoader({ locate: () => LOCATED, modules });

    const loaded = load();

    await expect(loaded).rejects.toThrow("Unexpected token");
  });

  it("rejects a loaded module that names no version", async () => {
    const modules = {
      load: (): Promise<ModuleLoad> => Promise.resolve({ outcome: "ok", value: { default: {} } }),
    };
    const load = createTypescriptLoader({ locate: () => LOCATED, modules });

    const loaded = load();

    await expect(loaded).rejects.toThrow(
      '[\n  {\n    "expected": "string",\n    "code": "invalid_type",\n    "path": [\n      "default",\n      "version"\n    ],\n    "message": "Invalid input: expected string, received undefined"\n  }\n]',
    );
  });
});

describe("loadInstalledTypescript", () => {
  it("reads the version of the typescript Hone resolves", async () => {
    const loaded = await loadInstalledTypescript();

    expect(loaded).toEqual({ default: { version: "6.0.3" } });
  });
});
