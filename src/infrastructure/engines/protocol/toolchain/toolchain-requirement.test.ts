import { describe, expect, it, vi } from "vitest";

import type { InstallForm } from "../../../node/modules/install-layout.ts";
import type { PackageLocationPort } from "../../../node/modules/package-location-port.ts";
import {
  createGatheredFailures,
  loadedPeer,
  supportedRange,
  type ToolchainRequirement,
  versionSupport,
} from "./toolchain-requirement.ts";

const TWO_MAJORS: ToolchainRequirement = {
  packageName: "eslint",
  peer: "optional",
  lines: [
    { floor: "9.28.0", below: "10.0.0" },
    { floor: "10.0.0", below: "11.0.0" },
  ],
};

const SPAN: ToolchainRequirement = {
  packageName: "typescript",
  peer: "required",
  lines: [{ floor: "4.8.4", below: "7.0.0" }],
};

const INSTALL_ROOT = "/repo/tools/hone";

const REPOSITORY_LOCATION = "/repo/node_modules/eslint/lib/api.js";

const createPackageLocation = (request: {
  readonly installRoot: string;
  readonly location: string;
  readonly installForm: InstallForm;
}): PackageLocationPort => ({
  installRoot: request.installRoot,
  installForm: request.installForm,
  locate: () => ({ outcome: "ok", value: request.location }),
});

const REPOSITORY_PACKAGE = createPackageLocation({
  installRoot: INSTALL_ROOT,
  location: REPOSITORY_LOCATION,
  installForm: "package",
});

const createPeerRequest = (request: {
  readonly version: string;
  readonly location: PackageLocationPort;
}) => ({
  requirement: TWO_MAJORS,
  location: request.location,
  load: () => Promise.resolve({ version: request.version }),
  versionOf: (peer: { readonly version: string }) => peer.version,
});

describe("createGatheredFailures", () => {
  it("gives a shadowed plugin and the missing eslint and parser together, the missing peers merged into one entry ahead of it", () => {
    const failures = [
      {
        kind: "toolchain-shadowed",
        packageName: "@typescript-eslint/eslint-plugin",
        location: "/repo/tools/hone/node_modules/@typescript-eslint/eslint-plugin/dist/index.js",
        installRoot: INSTALL_ROOT,
      },
      {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.28.0",
            found: { state: "not-installed" },
          },
        ],
      },
      {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "@typescript-eslint/parser",
            peer: "optional",
            supported: "^8.58.0",
            found: { state: "installed", version: "7.0.0" },
          },
        ],
      },
    ] as const;

    const gathered = createGatheredFailures({ failures });

    expect(gathered).toEqual([
      {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.28.0",
            found: { state: "not-installed" },
          },
          {
            packageName: "@typescript-eslint/parser",
            peer: "optional",
            supported: "^8.58.0",
            found: { state: "installed", version: "7.0.0" },
          },
        ],
      },
      {
        kind: "toolchain-shadowed",
        packageName: "@typescript-eslint/eslint-plugin",
        location: "/repo/tools/hone/node_modules/@typescript-eslint/eslint-plugin/dist/index.js",
        installRoot: INSTALL_ROOT,
      },
    ]);
  });

  it("gives every failure in its order when no peer is unavailable", () => {
    const failures = [
      {
        kind: "tool-failed",
        detail: { kind: "unconverted", text: "the boundary could not be read" },
      },
      {
        kind: "toolchain-shadowed",
        packageName: "eslint",
        location: "/repo/tools/hone/node_modules/eslint/lib/api.js",
        installRoot: INSTALL_ROOT,
      },
    ] as const;

    const gathered = createGatheredFailures({ failures });

    expect(gathered).toEqual([
      {
        kind: "tool-failed",
        detail: { kind: "unconverted", text: "the boundary could not be read" },
      },
      {
        kind: "toolchain-shadowed",
        packageName: "eslint",
        location: "/repo/tools/hone/node_modules/eslint/lib/api.js",
        installRoot: INSTALL_ROOT,
      },
    ]);
  });
});

describe("supportedRange", () => {
  it("renders a line that spans one major with a caret, and any other line as a floor and a bound, joined as npm writes alternatives", () => {
    const twoMajors = supportedRange({ requirement: TWO_MAJORS });
    const span = supportedRange({ requirement: SPAN });

    expect({ twoMajors, span }).toEqual({
      twoMajors: "^9.28.0 || ^10.0.0",
      span: ">=4.8.4 <7.0.0",
    });
  });
});

describe("versionSupport", () => {
  it.each([
    { version: "9.28.0", support: "supported" },
    { version: "9.39.5", support: "supported" },
    { version: "10.0.0", support: "supported" },
    { version: "10.11.0", support: "supported" },
    { version: "9.27.0", support: "unsupported" },
    { version: "8.57.1", support: "unsupported" },
    { version: "11.0.0", support: "unsupported" },
    { version: "not-a-version", support: "unsupported" },
  ])("reads $version as $support against ^9.28.0 || ^10.0.0", ({ version, support }) => {
    const actual = versionSupport({ requirement: TWO_MAJORS, version });

    expect(actual).toBe(support);
  });

  it.each([
    { version: "4.8.4", support: "supported" },
    { version: "5.9.3", support: "supported" },
    { version: "6.1.2", support: "supported" },
    { version: "4.8.3", support: "unsupported" },
    { version: "7.0.0", support: "unsupported" },
  ])("reads $version as $support against >=4.8.4 <7.0.0", ({ version, support }) => {
    const actual = versionSupport({ requirement: SPAN, version });

    expect(actual).toBe(support);
  });

  it.each(["10.12.0-rc.0", "11.0.0-alpha.1", "9.28.0-beta"])(
    "reads the prerelease %s as unsupported, as npm's ranges leave prereleases out",
    (version) => {
      const actual = versionSupport({ requirement: TWO_MAJORS, version });

      expect(actual).toBe("unsupported");
    },
  );
});

describe("loadedPeer", () => {
  it("hands back the module when it resolves outside the install and its version is supported", async () => {
    const request = createPeerRequest({ version: "10.11.0", location: REPOSITORY_PACKAGE });

    const found = await loadedPeer(request);

    expect(found).toEqual({ outcome: "ok", value: { version: "10.11.0" } });
  });

  it("names the package as not installed when it does not resolve", async () => {
    const locate = vi.fn<PackageLocationPort["locate"]>().mockThrow({
      code: "ERR_MODULE_NOT_FOUND",
      message: "Cannot find package 'eslint' imported from /repo/tools/hone/x.ts",
    });
    const request = createPeerRequest({
      version: "10.11.0",
      location: { installRoot: INSTALL_ROOT, installForm: "package", locate },
    });

    const found = await loadedPeer(request);

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.28.0 || ^10.0.0",
            found: { state: "not-installed" },
          },
        ],
      },
    });
  });

  it("names the package unloadable when a different error code names the peer", async () => {
    const locate = vi.fn<PackageLocationPort["locate"]>().mockThrow({
      code: "ERR_INVALID_PACKAGE_CONFIG",
      message: "Invalid package config for 'eslint' imported from /repo/tools/hone/x.ts",
    });
    const request = createPeerRequest({
      version: "10.11.0",
      location: { installRoot: INSTALL_ROOT, installForm: "package", locate },
    });

    const found = await loadedPeer(request);

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.28.0 || ^10.0.0",
            found: {
              state: "unloadable",
              cause: { kind: "parser-text", parser: "node", text: "[object Object]" },
            },
          },
        ],
      },
    });
  });

  it("names the package unloadable, with the URL it resolved to, when that URL is not a file, and never loads it", async () => {
    const load = vi.fn<() => Promise<{ readonly version: string }>>();
    const request = createPeerRequest({
      version: "10.11.0",
      location: {
        installRoot: INSTALL_ROOT,
        installForm: "package",
        locate: () => ({
          outcome: "failed",
          error: {
            kind: "not-a-file-url",
            url: "node:eslint",
            detail: "the text is not a file: URL",
          },
        }),
      },
    });

    const found = await loadedPeer({ ...request, load });

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.28.0 || ^10.0.0",
            found: {
              state: "unloadable",
              cause: {
                kind: "package-unlocatable",
                url: "node:eslint",
                detail: "the text is not a file: URL",
              },
            },
          },
        ],
      },
    });
    expect(load).not.toHaveBeenCalled();
  });

  it("names the package as shadowed, with where it resolved, when it resolves from inside the core install, and never loads it", async () => {
    const load = vi.fn<() => Promise<{ readonly version: string }>>();
    const location = createPackageLocation({
      installRoot: INSTALL_ROOT,
      location: `${INSTALL_ROOT}/node_modules/eslint/lib/api.js`,
      installForm: "package",
    });
    const request = createPeerRequest({ version: "10.11.0", location });

    const found = await loadedPeer({ ...request, load });

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-shadowed",
        packageName: "eslint",
        location: "/repo/tools/hone/node_modules/eslint/lib/api.js",
        installRoot: INSTALL_ROOT,
      },
    });
    expect(load).not.toHaveBeenCalled();
  });

  it("loads a peer that resolves inside a source checkout of core, whose dependencies are the checkout's own development install", async () => {
    const location = createPackageLocation({
      installRoot: INSTALL_ROOT,
      location: `${INSTALL_ROOT}/node_modules/eslint/lib/api.js`,
      installForm: "source",
    });
    const request = createPeerRequest({ version: "10.11.0", location });

    const found = await loadedPeer(request);

    expect(found).toEqual({ outcome: "ok", value: { version: "10.11.0" } });
  });

  it("reads Windows separators when deciding the package resolves from inside the install", async () => {
    const location = createPackageLocation({
      installRoot: "C:\\repo\\tools\\hone",
      location: "C:\\repo\\tools\\hone\\node_modules\\eslint\\lib\\api.js",
      installForm: "package",
    });
    const request = createPeerRequest({ version: "10.11.0", location });

    const found = await loadedPeer(request);

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-shadowed",
        packageName: "eslint",
        location: "C:\\repo\\tools\\hone\\node_modules\\eslint\\lib\\api.js",
        installRoot: "C:\\repo\\tools\\hone",
      },
    });
  });

  it("does not take a sibling folder sharing the install's name as a prefix for the install", async () => {
    const location = createPackageLocation({
      installRoot: INSTALL_ROOT,
      location: "/repo/tools/hone-old/node_modules/eslint/lib/api.js",
      installForm: "package",
    });
    const request = createPeerRequest({ version: "10.11.0", location });

    const found = await loadedPeer(request);

    expect(found).toEqual({ outcome: "ok", value: { version: "10.11.0" } });
  });

  it("names the installed version when it is outside the supported range", async () => {
    const request = createPeerRequest({ version: "8.57.1", location: REPOSITORY_PACKAGE });

    const found = await loadedPeer(request);

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.28.0 || ^10.0.0",
            found: { state: "installed", version: "8.57.1" },
          },
        ],
      },
    });
  });

  it("names the package unloadable when loading it fails to resolve its own dependency", async () => {
    const request = createPeerRequest({ version: "10.11.0", location: REPOSITORY_PACKAGE });
    const load = vi.fn<() => Promise<{ readonly version: string }>>().mockRejectedValue({
      code: "ERR_MODULE_NOT_FOUND",
      message: "Cannot find package 'espree' imported from /repo/node_modules/eslint/lib/api.js",
    });

    const found = await loadedPeer({ ...request, load });

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.28.0 || ^10.0.0",
            found: {
              state: "unloadable",
              cause: { kind: "parser-text", parser: "node", text: "[object Object]" },
            },
          },
        ],
      },
    });
  });

  it("names the package unloadable, without tagging the text as Node's, when its version cannot be read", async () => {
    const request = createPeerRequest({ version: "10.11.0", location: REPOSITORY_PACKAGE });
    const unavailable = new Error("no version export");
    const versionOf = vi.fn<(peer: object) => string>().mockThrow(unavailable);

    const found = await loadedPeer({ ...request, versionOf });

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.28.0 || ^10.0.0",
            found: {
              state: "unloadable",
              cause: { kind: "unconverted", text: "no version export" },
            },
          },
        ],
      },
    });
  });
});
