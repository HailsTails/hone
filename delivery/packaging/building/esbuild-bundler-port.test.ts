import { assert, describe, expect, it } from "vitest";

import { createDefaultPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { createEsbuildBundlerPort } from "./esbuild-bundler-port.ts";

const SOURCE_ROOT = `${import.meta.dirname}/../../..`;

const bundler = createEsbuildBundlerPort({ path: createDefaultPathPort({}) });

describe("createEsbuildBundlerPort bundle", () => {
  it("emits each entry at its own repository path with its inputs and the imports it left external", async () => {
    const bundled = await bundler.bundle({
      sourceRoot: SOURCE_ROOT,
      entryPoints: ["src/infrastructure/node/modules/module-loader-port.ts"],
      external: [],
      target: "node22",
    });

    expect(bundled).toEqual({
      outcome: "ok",
      value: {
        outputs: [
          {
            path: "src/infrastructure/node/modules/module-loader-port.js",
            text: expect.any(String),
            entryPoint: "src/infrastructure/node/modules/module-loader-port.ts",
            inputs: ["src/infrastructure/node/modules/module-loader-port.ts"],
            externalImports: ["node:url"],
          },
        ],
        packageRoots: [],
      },
    });
  });

  it("keeps the requested externals out of the bundle", async () => {
    const bundled = await bundler.bundle({
      sourceRoot: SOURCE_ROOT,
      entryPoints: ["src/infrastructure/node/process/execution-port.ts"],
      external: ["zod"],
      target: "node22",
    });

    expect(bundled).toEqual({
      outcome: "ok",
      value: {
        outputs: [
          {
            path: "src/infrastructure/node/process/execution-port.js",
            text: expect.any(String),
            entryPoint: "src/infrastructure/node/process/execution-port.ts",
            inputs: [
              "src/infrastructure/node/process/execution-port.ts",
              "src/infrastructure/content-files/zod-text.ts",
              "src/domain/failure-detail.ts",
              "src/infrastructure/node/node-text.ts",
              "src/infrastructure/node/process/command-shim-launch.ts",
              "src/domain/escaped-byte.ts",
              "src/infrastructure/node/process/lossless-text.ts",
              "src/infrastructure/node/process/reply-pipe.ts",
            ],
            externalImports: ["node:child_process", "zod", "zod"],
          },
        ],
        packageRoots: [],
      },
    });
  });

  it("names the installed package whose code the bundle carries when it isn't external", async () => {
    const bundled = await bundler.bundle({
      sourceRoot: SOURCE_ROOT,
      entryPoints: ["src/infrastructure/node/process/execution-port.ts"],
      external: [],
      target: "node22",
    });

    assert(bundled.outcome === "ok");
    expect(bundled.value.packageRoots).toEqual([expect.stringMatching(/node_modules\/zod$/u)]);
  });

  it("returns bundle-failed when an entry cannot be bundled", async () => {
    const bundled = await bundler.bundle({
      sourceRoot: SOURCE_ROOT,
      entryPoints: ["src/infrastructure/node/absent-port.ts"],
      external: [],
      target: "node22",
    });

    expect(bundled).toEqual({
      outcome: "failed",
      error: { kind: "bundle-failed", detail: expect.any(String) },
    });
  });
});
