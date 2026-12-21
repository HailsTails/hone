import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { createDefaultDirectoryPort } from "../infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort, createPathPort } from "../infrastructure/node/path-port.ts";
import { type BuildPlugin, createEslintPlugin } from "./eslint-plugin-build.ts";

describe("createEslintPlugin", () => {
  it("gives the install root's load failure when the entry is not a file URL", async () => {
    const request = {
      moduleUrl: "https://example.com/hone/src/eslint-plugin.ts",
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      buildPlugin: vi.fn<BuildPlugin<string>>(),
    };

    const built = await createEslintPlugin(request);

    expect(request.buildPlugin).not.toHaveBeenCalled();
    expect(built).toEqual({
      outcome: "failed",
      error:
        "load failure: install-root-unresolvable https://example.com/hone/src/eslint-plugin.ts the text is not a file: URL\n",
    });
  });

  it("gives the run's load failure line when the tool catalogue cannot be read", async () => {
    const rulesFolder = createAbsoluteRoot("/install/rules");
    assert(rulesFolder.outcome === "ok");
    const request = {
      moduleUrl: "file:///install/src/eslint-plugin.ts",
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unreadable", path: "/install/rules", detail: "EACCES" },
        }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      directory: {
        list: vi.fn<DirectoryPort["list"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "directory-unreadable",
            path: rulesFolder.value,
            detail: "EACCES",
          },
        }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      buildPlugin: vi.fn<BuildPlugin<string>>(),
    };

    const built = await createEslintPlugin(request);

    expect(request.buildPlugin).not.toHaveBeenCalled();
    expect(built).toEqual({
      outcome: "failed",
      error:
        "load failure: catalogue-not-read /install/rules: the symptom catalogue is missing from this install; reinstall @hailstails/hone",
    });
  });

  it("builds the plugin from the tool catalogue's checks at the install root above its entry", async () => {
    const plugin = {
      meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
      rules: {},
    };
    const request = {
      moduleUrl: new URL("../eslint-plugin.ts", import.meta.url).href,
      path: createDefaultPathPort({}),
      fileText: createDefaultFileTextPort({}),
      directory: createDefaultDirectoryPort({}),
      modules: createDefaultModuleLoaderPort({}),
      buildPlugin: vi
        .fn<BuildPlugin<typeof plugin>>()
        .mockResolvedValue({ outcome: "ok", value: plugin }),
    };

    const built = await createEslintPlugin(request);

    expect(built).toEqual({ outcome: "ok", value: plugin });
    expect(request.buildPlugin).toHaveBeenCalledOnce();
  });

  it("words the plugin's build failure as the load failure line the run prints", async () => {
    const request = {
      moduleUrl: new URL("../eslint-plugin.ts", import.meta.url).href,
      path: createDefaultPathPort({}),
      fileText: createDefaultFileTextPort({}),
      directory: createDefaultDirectoryPort({}),
      modules: createDefaultModuleLoaderPort({}),
      buildPlugin: vi.fn<BuildPlugin<string>>().mockResolvedValue({
        outcome: "failed",
        error: {
          kind: "runner-failed",
          mechanism: "eslint",
          failure: { kind: "tool-failed", detail: "the core rules module is malformed" },
        },
      }),
    };

    const built = await createEslintPlugin(request);

    expect(built).toEqual({
      outcome: "failed",
      error: "load failure: runner-failed eslint tool-failed the core rules module is malformed\n",
    });
  });
});
