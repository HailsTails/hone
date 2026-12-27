import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { PackageManifestPort } from "../../../../../application/ports/host/package-manifest-port.ts";
import { mapTextToJson } from "../../../../content-files/parsed-json.ts";
import { createReadOxlintToolchain } from "./oxlint-toolchain.ts";

describe("readOxlintToolchain", () => {
  it("names an unsupported Oxlint version and missing plugin peers", () => {
    const readManifest = vi
      .fn<PackageManifestPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "/repo/oxlint/package.json" })
      .mockReturnValue({
        outcome: "failed",
        error: {
          kind: "package-manifest-unresolved",
          detail: { kind: "parser-text", parser: "node", text: "Not installed" },
        },
      });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: '{"version":"1.94.0"}' });
    const readToolchain = createReadOxlintToolchain({
      text: { read },
      manifests: { read: readManifest },
    });

    const toolchain = readToolchain({
      folder: "/repo",
      peerFolders: ["/install/piece"],
      typeNeed: "needs-no-types",
    });

    expect(toolchain).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "oxlint",
            peer: "optional",
            supported: "^1.95.0",
            found: { state: "installed", version: "1.94.0" },
          },
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.39.5 || ^10.15.0",
            found: { state: "not-installed" },
          },
          {
            packageName: "@typescript-eslint/parser",
            peer: "optional",
            supported: "^8.58.0",
            found: { state: "not-installed" },
          },
          {
            packageName: "@typescript-eslint/eslint-plugin",
            peer: "optional",
            supported: "^8.58.0",
            found: { state: "not-installed" },
          },
        ],
      },
    });
  });

  it("names only typescript-eslint's plugin, read from the reusing piece's folder, when Oxlint is supported and the plugin is missing", () => {
    const readManifest = vi
      .fn<PackageManifestPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "/repo/node_modules/oxlint/package.json" })
      .mockReturnValueOnce({ outcome: "ok", value: "/piece/node_modules/eslint/package.json" })
      .mockReturnValueOnce({
        outcome: "ok",
        value: "/piece/node_modules/@typescript-eslint/parser/package.json",
      })
      .mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "package-manifest-unresolved",
          detail: { kind: "parser-text", parser: "node", text: "Not installed" },
        },
      });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: '{"version":"1.95.0"}' })
      .mockReturnValueOnce({ outcome: "ok", value: '{"version":"10.15.0"}' })
      .mockReturnValueOnce({ outcome: "ok", value: '{"version":"8.73.0"}' });
    const readToolchain = createReadOxlintToolchain({
      text: { read },
      manifests: { read: readManifest },
    });

    const toolchain = readToolchain({
      folder: "/repo",
      peerFolders: ["/piece"],
      typeNeed: "needs-no-types",
    });

    expect({ toolchain, manifests: readManifest.mock.calls }).toEqual({
      toolchain: {
        outcome: "failed",
        error: {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "@typescript-eslint/eslint-plugin",
              peer: "optional",
              supported: "^8.58.0",
              found: { state: "not-installed" },
            },
          ],
        },
      },
      manifests: [
        [{ folder: "/repo", packageName: "oxlint" }],
        [{ folder: "/piece", packageName: "eslint" }],
        [{ folder: "/piece", packageName: "@typescript-eslint/parser" }],
        [{ folder: "/piece", packageName: "@typescript-eslint/eslint-plugin" }],
      ],
    });
  });

  it("names an installed Oxlint whose manifest gives no version as unversioned", () => {
    const readManifest = vi
      .fn<PackageManifestPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "/repo/node_modules/oxlint/package.json" });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: '{"name":"oxlint"}' });
    const readToolchain = createReadOxlintToolchain({
      text: { read },
      manifests: { read: readManifest },
    });

    const toolchain = readToolchain({
      folder: "/repo",
      peerFolders: [],
      typeNeed: "needs-no-types",
    });

    expect(toolchain).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "oxlint",
            peer: "optional",
            supported: "^1.95.0",
            found: { state: "manifest-unversioned" },
          },
        ],
      },
    });
  });

  it("names an installed Oxlint whose manifest is no JSON with the parser's words", () => {
    const readManifest = vi
      .fn<PackageManifestPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "/repo/node_modules/oxlint/package.json" });
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{" });
    const parserWords = mapTextToJson({ text: "{" });
    assert(parserWords.outcome === "failed");
    const readToolchain = createReadOxlintToolchain({
      text: { read },
      manifests: { read: readManifest },
    });

    const toolchain = readToolchain({
      folder: "/repo",
      peerFolders: [],
      typeNeed: "needs-no-types",
    });

    expect(toolchain).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "oxlint",
            peer: "optional",
            supported: "^1.95.0",
            found: {
              state: "manifest-unparseable",
              detail: parserWords.error,
            },
          },
        ],
      },
    });
  });

  it("names an installed Oxlint whose manifest can't be read as unloadable, with the read's detail", () => {
    const readManifest = vi
      .fn<PackageManifestPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "/repo/node_modules/oxlint/package.json" });
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unreadable",
        path: "/repo/node_modules/oxlint/package.json",
        detail: "EACCES: permission denied",
      },
    });
    const readToolchain = createReadOxlintToolchain({
      text: { read },
      manifests: { read: readManifest },
    });

    const toolchain = readToolchain({
      folder: "/repo",
      peerFolders: [],
      typeNeed: "needs-no-types",
    });

    expect(toolchain).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "oxlint",
            peer: "optional",
            supported: "^1.95.0",
            found: { state: "unloadable", detail: "EACCES: permission denied" },
          },
        ],
      },
    });
  });

  it("names the missing tsgolint, read from the repository, when a check needs types", () => {
    const readManifest = vi
      .fn<PackageManifestPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "/repo/node_modules/oxlint/package.json" })
      .mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "package-manifest-unresolved",
          detail: { kind: "parser-text", parser: "node", text: "Not installed" },
        },
      });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: '{"version":"1.95.0"}' });
    const readToolchain = createReadOxlintToolchain({
      text: { read },
      manifests: { read: readManifest },
    });

    const toolchain = readToolchain({ folder: "/repo", peerFolders: [], typeNeed: "needs-types" });

    expect(toolchain).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "oxlint-tsgolint",
            peer: "optional",
            supported: "^7.0.2008",
            found: { state: "not-installed" },
          },
        ],
      },
    });
  });

  it("gives Oxlint's path when a check needs types and tsgolint is supported", () => {
    const readManifest = vi
      .fn<PackageManifestPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "/repo/node_modules/oxlint/package.json" })
      .mockReturnValueOnce({
        outcome: "ok",
        value: "/repo/node_modules/oxlint-tsgolint/package.json",
      });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: '{"version":"1.95.0"}' })
      .mockReturnValueOnce({ outcome: "ok", value: '{"version":"7.0.2008"}' });
    const readToolchain = createReadOxlintToolchain({
      text: { read },
      manifests: { read: readManifest },
    });

    const toolchain = readToolchain({ folder: "/repo", peerFolders: [], typeNeed: "needs-types" });

    expect(toolchain).toEqual({
      outcome: "ok",
      value: expect.stringMatching(/node_modules[/\\]oxlint[/\\]bin[/\\]oxlint$/u),
    });
  });
});
