import { describe, expect, it, vi } from "vitest";

import type { InstallForm } from "../../../node/modules/install-layout.ts";
import type { PackageLocationPort } from "../../../node/modules/package-location-port.ts";
import {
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

const locatedAt = (request: {
  readonly installRoot: string;
  readonly location: string;
  readonly installForm: InstallForm;
}): PackageLocationPort => ({
  installRoot: request.installRoot,
  installForm: request.installForm,
  locate: () => ({ outcome: "ok", value: request.location }),
});

const peerAt = (request: { readonly version: string }) => ({
  requirement: TWO_MAJORS,
  location: locatedAt({
    installRoot: INSTALL_ROOT,
    location: REPOSITORY_LOCATION,
    installForm: "package",
  }),
  load: () => Promise.resolve({ version: request.version }),
  versionOf: (peer: { readonly version: string }) => peer.version,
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
    const supported = versionSupport({ requirement: TWO_MAJORS, version });

    expect(supported).toBe(support);
  });

  it.each([
    { version: "4.8.4", support: "supported" },
    { version: "5.9.3", support: "supported" },
    { version: "6.1.2", support: "supported" },
    { version: "4.8.3", support: "unsupported" },
    { version: "7.0.0", support: "unsupported" },
  ])("reads $version as $support against >=4.8.4 <7.0.0", ({ version, support }) => {
    const supported = versionSupport({ requirement: SPAN, version });

    expect(supported).toBe(support);
  });

  it.each(["10.12.0-rc.0", "11.0.0-alpha.1", "9.28.0-beta"])(
    "reads the prerelease %s as unsupported, as npm's ranges leave prereleases out",
    (version) => {
      const supported = versionSupport({ requirement: TWO_MAJORS, version });

      expect(supported).toBe("unsupported");
    },
  );
});

describe("loadedPeer", () => {
  it("hands back the module when it resolves outside the install and its version is supported", async () => {
    const loaded = await loadedPeer(peerAt({ version: "10.11.0" }));

    expect(loaded).toEqual({
      outcome: "ok",
      value: { version: "10.11.0" },
    });
  });

  it("names the package as not installed when it does not resolve", async () => {
    const loaded = await loadedPeer({
      ...peerAt({ version: "10.11.0" }),
      location: {
        installRoot: INSTALL_ROOT,
        installForm: "package",
        locate: vi.fn<PackageLocationPort["locate"]>().mockThrow({
          code: "ERR_MODULE_NOT_FOUND",
          message: "Cannot find package 'eslint' imported from /repo/tools/hone/x.ts",
        }),
      },
    });

    expect(loaded).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.28.0 || ^10.0.0",
            found: "not installed",
          },
        ],
      },
    });
  });

  it("names the package unloadable, with the URL it resolved to, when that URL is not a file, and never loads it", async () => {
    const load = vi.fn<() => Promise<{ readonly version: string }>>();

    const loaded = await loadedPeer({
      ...peerAt({ version: "10.11.0" }),
      load,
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

    expect(loaded).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.28.0 || ^10.0.0",
            found: "unloadable: node:eslint (the text is not a file: URL)",
          },
        ],
      },
    });
    expect(load).not.toHaveBeenCalled();
  });

  it("names the package as shadowed, with where it resolved, when it resolves from inside the core install, and never loads it", async () => {
    const load = vi.fn<() => Promise<{ readonly version: string }>>();
    const location = "/repo/tools/hone/node_modules/eslint/lib/api.js";

    const loaded = await loadedPeer({
      ...peerAt({ version: "10.11.0" }),
      location: locatedAt({ installRoot: INSTALL_ROOT, location, installForm: "package" }),
      load,
    });

    expect(loaded).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-shadowed",
        packageName: "eslint",
        location,
        installRoot: INSTALL_ROOT,
      },
    });
    expect(load).not.toHaveBeenCalled();
  });

  it("loads a peer that resolves inside a source checkout of core, whose dependencies are the checkout's own development install", async () => {
    const loaded = await loadedPeer({
      ...peerAt({ version: "10.11.0" }),
      location: locatedAt({
        installRoot: INSTALL_ROOT,
        location: "/repo/tools/hone/node_modules/eslint/lib/api.js",
        installForm: "source",
      }),
    });

    expect(loaded).toEqual({ outcome: "ok", value: { version: "10.11.0" } });
  });

  it("reads Windows separators when deciding the package resolves from inside the install", async () => {
    const loaded = await loadedPeer({
      ...peerAt({ version: "10.11.0" }),
      location: locatedAt({
        installRoot: "C:\\repo\\tools\\hone",
        location: "C:\\repo\\tools\\hone\\node_modules\\eslint\\lib\\api.js",
        installForm: "package",
      }),
    });

    expect(loaded).toMatchObject({ outcome: "failed", error: { kind: "toolchain-shadowed" } });
  });

  it("does not take a sibling folder sharing the install's name as a prefix for the install", async () => {
    const loaded = await loadedPeer({
      ...peerAt({ version: "10.11.0" }),
      location: locatedAt({
        installRoot: INSTALL_ROOT,
        location: "/repo/tools/hone-old/node_modules/eslint/lib/api.js",
        installForm: "package",
      }),
    });

    expect(loaded).toMatchObject({ outcome: "ok" });
  });

  it("names the installed version when it is outside the supported range", async () => {
    const loaded = await loadedPeer(peerAt({ version: "8.57.1" }));

    expect(loaded).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.28.0 || ^10.0.0",
            found: "8.57.1",
          },
        ],
      },
    });
  });

  it("names the package unloadable with the loader's message when it resolves but fails to load, including a missing package of its own", async () => {
    const absentPackage = "espree-absent-from-hone";

    const loaded = await loadedPeer({
      ...peerAt({ version: "10.11.0" }),
      load: () => import(absentPackage),
    });

    expect(loaded).toMatchObject({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            found: expect.stringMatching(
              /^unloadable: Cannot find package 'espree-absent-from-hone'/,
            ),
          },
        ],
      },
    });
  });

  it("names the package unloadable when its version cannot be read", async () => {
    const loaded = await loadedPeer({
      ...peerAt({ version: "10.11.0" }),
      versionOf: vi.fn<(peer: object) => string>().mockThrow(new Error("no version export")),
    });

    expect(loaded).toMatchObject({
      outcome: "failed",
      error: { peers: [{ found: "unloadable: no version export" }] },
    });
  });
});
