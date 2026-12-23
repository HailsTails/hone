import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { readCoreInstall } from "./core-install.ts";

const INSTALL_ROOT = "/repo/node_modules/@hailstails/hone";

const posixPath = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const createFileText = (request: { readonly text: string }): FileTextPort => ({
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: request.text }),
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  write: vi.fn<FileTextPort["write"]>(),
});

describe("readCoreInstall", () => {
  it("is the package its package.json names when built core runs, reading only that manifest", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText = createFileText({ text: '{ "name": "@hailstails/hone", "type": "module" }' });

    const install = readCoreInstall({
      fileText,
      path: posixPath,
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    expect(install).toEqual({
      outcome: "ok",
      value: { form: "package", root: installRoot.value, name: "@hailstails/hone" },
    });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({
      path: "/repo/node_modules/@hailstails/hone/package.json",
    });
  });

  it("is a source checkout when core runs from source, reading no manifest even when one names a package", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText = createFileText({ text: '{ "name": "@hailstails/hone", "type": "module" }' });

    const install = readCoreInstall({
      fileText,
      path: posixPath,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
    });

    expect(install).toEqual({ outcome: "ok", value: { form: "source" } });
    expect(fileText.read).not.toHaveBeenCalled();
  });

  it("fails as tool-failed when built core's package.json names no package", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const coreInstall = readCoreInstall({
      fileText: createFileText({ text: '{ "private": true, "type": "module" }' }),
      path: posixPath,
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    expect(coreInstall).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "install-manifest-unnamed",
          manifest: "/repo/node_modules/@hailstails/hone/package.json",
        },
      },
    });
  });

  it("fails as tool-failed naming the manifest when built core's package.json cannot be read", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const coreInstall = readCoreInstall({
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "unreadable",
            path: "/repo/node_modules/@hailstails/hone/package.json",
            detail: "ENOENT",
          },
        }),
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: posixPath,
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    expect(coreInstall).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "install-manifest-unreadable",
          manifest: "/repo/node_modules/@hailstails/hone/package.json",
          detail: "ENOENT",
        },
      },
    });
  });

  it("fails as tool-failed naming the manifest when it is not JSON", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const coreInstall = readCoreInstall({
      fileText: createFileText({ text: "{ name" }),
      path: posixPath,
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    expect(coreInstall).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "install-manifest-unparseable",
          manifest: "/repo/node_modules/@hailstails/hone/package.json",
          detail: {
            kind: "parser-text",
            parser: "json",
            text: "Expected property name or '}' in JSON at position 2 (line 1 column 3)",
          },
        },
      },
    });
  });
});
