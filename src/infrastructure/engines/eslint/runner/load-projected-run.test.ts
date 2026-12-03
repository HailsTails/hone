import { describe, expect, it, vi } from "vitest";

import type { FileRemovalPort } from "../../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { loadProjectedRun } from "./load-projected-run.ts";
import {
  defaultEslintToolchainModules,
  type EslintToolchainPeers,
} from "./toolchain/eslint-toolchain.ts";

describe("loadProjectedRun", () => {
  it("fails with the toolchain's load failure when ESLint cannot be located", async () => {
    const peers: EslintToolchainPeers = {
      location: {
        installRoot: "/install",
        installForm: "source",
        locate: ({ packageName }) => ({
          outcome: "failed",
          error: { kind: "not-a-file-url", url: `node:${packageName}`, detail: "not a file URL" },
        }),
      },
      modules: defaultEslintToolchainModules,
    };

    const loaded = await loadProjectedRun({
      peers,
      platform: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>(),
          exists: vi.fn<FileTextPort["exists"]>(),
          write: vi.fn<FileTextPort["write"]>(),
        },
        fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
        moduleExtension: ".ts",
      },
    });

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.39.5 || ^10.15.0",
            found: "unloadable: node:eslint (not a file URL)",
          },
          {
            packageName: "@typescript-eslint/parser",
            peer: "optional",
            supported: "^8.73.0",
            found: "unloadable: node:@typescript-eslint/parser (not a file URL)",
          },
          {
            packageName: "@typescript-eslint/eslint-plugin",
            peer: "optional",
            supported: "^8.73.0",
            found: "unloadable: node:@typescript-eslint/eslint-plugin (not a file URL)",
          },
        ],
      },
    });
  });
});
