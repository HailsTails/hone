import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { coreInstallOf } from "./core-install.ts";

const INSTALL_ROOT = "/repo/node_modules/@hailstails/hone";

const MANIFEST = "/repo/node_modules/@hailstails/hone/package.json";

const posixPath = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const fileTextHolding = (request: { readonly text: string }): FileTextPort => ({
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: request.text }),
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  write: vi.fn<FileTextPort["write"]>(),
});

const fileTextFailingToRead: FileTextPort = {
  read: ({ path }) => ({
    outcome: "failed",
    error: { kind: "unreadable", path, detail: "ENOENT" },
  }),
  exists: vi.fn<FileTextPort["exists"]>(),
  write: vi.fn<FileTextPort["write"]>(),
};

describe("coreInstallOf", () => {
  it("is the package its package.json names when built core runs, reading only that manifest", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText = fileTextHolding({ text: '{ "name": "@hailstails/hone", "type": "module" }' });

    const install = coreInstallOf({
      fileText,
      path: posixPath,
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    expect({ install, read: vi.mocked(fileText.read).mock.calls }).toEqual({
      install: {
        outcome: "ok",
        value: { form: "package", root: installRoot.value, name: "@hailstails/hone" },
      },
      read: [[{ path: MANIFEST }]],
    });
  });

  it("is a source checkout when core runs from source, reading no manifest even when one names a package", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText = fileTextHolding({ text: '{ "name": "@hailstails/hone", "type": "module" }' });

    const install = coreInstallOf({
      fileText,
      path: posixPath,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
    });

    expect({ install, read: vi.mocked(fileText.read).mock.calls }).toEqual({
      install: { outcome: "ok", value: { form: "source" } },
      read: [],
    });
  });

  it("fails as tool-failed when built core's package.json names no package", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const coreInstall = coreInstallOf({
      fileText: fileTextHolding({ text: '{ "private": true, "type": "module" }' }),
      path: posixPath,
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    expect(coreInstall).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail:
          "the core install's /repo/node_modules/@hailstails/hone/package.json names no package",
      },
    });
  });

  it("fails as tool-failed naming the manifest when built core's package.json cannot be read", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const coreInstall = coreInstallOf({
      fileText: fileTextFailingToRead,
      path: posixPath,
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    expect(coreInstall).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail:
          "the core install's /repo/node_modules/@hailstails/hone/package.json cannot be read: ENOENT",
      },
    });
  });

  it("fails as tool-failed naming the manifest when it is not JSON", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const coreInstall = coreInstallOf({
      fileText: fileTextHolding({ text: "{ name" }),
      path: posixPath,
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    expect(coreInstall).toMatchObject({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: expect.stringContaining(
          "the core install's /repo/node_modules/@hailstails/hone/package.json is not JSON:",
        ),
      },
    });
  });
});
