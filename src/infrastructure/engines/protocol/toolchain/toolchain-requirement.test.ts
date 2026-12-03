import { describe, expect, it, vi } from "vitest";

import type { InstallForm } from "../../../node/modules/install-layout.ts";
import type { PackageLocationPort } from "../../../node/modules/package-location-port.ts";
import {
  createUnavailablePeer,
  loadedPeer,
  loadPeer,
  mapPeerFailureToRunnerFailure,
  type PeerFailure,
  type PeerState,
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

const missingPackage = (request: { readonly packageName: string }): Error =>
  Object.assign(
    new Error(`Cannot find package '${request.packageName}' imported from ${INSTALL_ROOT}/x.ts`),
    {
      code: "ERR_MODULE_NOT_FOUND",
    },
  );

const locatedAt = (request: {
  readonly installRoot: string;
  readonly location: string;
  readonly installForm?: InstallForm;
}): PackageLocationPort => ({
  installRoot: request.installRoot,
  installForm: request.installForm ?? "package",
  locate: () => ({ outcome: "ok", value: request.location }),
});

const peerAt = (request: { readonly version: string; readonly location?: string }) => ({
  requirement: TWO_MAJORS,
  location: locatedAt({
    installRoot: INSTALL_ROOT,
    location: request.location ?? REPOSITORY_LOCATION,
  }),
  load: () => Promise.resolve({ version: request.version }),
  versionOf: (peer: { readonly version: string }) => peer.version,
});

describe("supportedRange", () => {
  it("renders a line that spans one major with a caret, and any other line as a floor and a bound, joined as npm writes alternatives", () => {
    expect({
      twoMajors: supportedRange({ requirement: TWO_MAJORS }),
      span: supportedRange({ requirement: SPAN }),
    }).toEqual({ twoMajors: "^9.28.0 || ^10.0.0", span: ">=4.8.4 <7.0.0" });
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
    expect(versionSupport({ requirement: TWO_MAJORS, version })).toBe(support);
  });

  it.each([
    { version: "4.8.4", support: "supported" },
    { version: "5.9.3", support: "supported" },
    { version: "6.1.2", support: "supported" },
    { version: "4.8.3", support: "unsupported" },
    { version: "7.0.0", support: "unsupported" },
  ])("reads $version as $support against >=4.8.4 <7.0.0", ({ version, support }) => {
    expect(versionSupport({ requirement: SPAN, version })).toBe(support);
  });

  it.each(["10.12.0-rc.0", "11.0.0-alpha.1", "9.28.0-beta"])(
    "reads the prerelease %s as unsupported, as npm's ranges leave prereleases out",
    (version) => {
      expect(versionSupport({ requirement: TWO_MAJORS, version })).toBe("unsupported");
    },
  );
});

describe("loadedPeer", () => {
  it("hands back the module when it resolves outside the install and its version is supported", async () => {
    await expect(loadedPeer(peerAt({ version: "10.11.0" }))).resolves.toEqual({
      outcome: "ok",
      value: { version: "10.11.0" },
    });
  });

  it("names the package as not installed when it does not resolve", async () => {
    await expect(
      loadedPeer({
        ...peerAt({ version: "10.11.0" }),
        location: {
          installRoot: INSTALL_ROOT,
          installForm: "package",
          locate: vi
            .fn<PackageLocationPort["locate"]>()
            .mockThrow(missingPackage({ packageName: "eslint" })),
        },
      }),
    ).resolves.toEqual({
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
    await expect(
      loadedPeer({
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
      }),
    ).resolves.toEqual({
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
    await expect(
      loadedPeer({
        ...peerAt({
          version: "10.11.0",
          location: `${INSTALL_ROOT}/node_modules/eslint/lib/api.js`,
        }),
        load,
      }),
    ).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-shadowed",
        packageName: "eslint",
        location: `${INSTALL_ROOT}/node_modules/eslint/lib/api.js`,
        installRoot: INSTALL_ROOT,
      },
    });
    expect(load).not.toHaveBeenCalled();
  });

  it("loads a peer that resolves inside a source checkout of core, whose dependencies are the checkout's own development install", async () => {
    await expect(
      loadedPeer({
        ...peerAt({ version: "10.11.0" }),
        location: locatedAt({
          installRoot: INSTALL_ROOT,
          location: `${INSTALL_ROOT}/node_modules/eslint/lib/api.js`,
          installForm: "source",
        }),
      }),
    ).resolves.toEqual({ outcome: "ok", value: { version: "10.11.0" } });
  });

  it("reads Windows separators when deciding the package resolves from inside the install", async () => {
    await expect(
      loadedPeer({
        ...peerAt({ version: "10.11.0" }),
        location: locatedAt({
          installRoot: "C:\\repo\\tools\\hone",
          location: "C:\\repo\\tools\\hone\\node_modules\\eslint\\lib\\api.js",
        }),
      }),
    ).resolves.toMatchObject({ outcome: "failed", error: { kind: "toolchain-shadowed" } });
  });

  it("does not take a sibling folder sharing the install's name as a prefix for the install", async () => {
    await expect(
      loadedPeer(
        peerAt({
          version: "10.11.0",
          location: "/repo/tools/hone-old/node_modules/eslint/lib/api.js",
        }),
      ),
    ).resolves.toMatchObject({ outcome: "ok" });
  });

  it("names the installed version when it is outside the supported range", async () => {
    await expect(loadedPeer(peerAt({ version: "8.57.1" }))).resolves.toEqual({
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
    await expect(
      loadedPeer({
        ...peerAt({ version: "10.11.0" }),
        load: () => Promise.reject(missingPackage({ packageName: "espree" })),
      }),
    ).resolves.toMatchObject({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [{ found: expect.stringMatching(/^unloadable: Cannot find package 'espree'/) }],
      },
    });
  });

  it("names the package unloadable when its version cannot be read", async () => {
    await expect(
      loadedPeer({
        ...peerAt({ version: "10.11.0" }),
        versionOf: vi.fn<(peer: object) => string>().mockThrow(new Error("no version export")),
      }),
    ).resolves.toMatchObject({
      outcome: "failed",
      error: { peers: [{ found: "unloadable: no version export" }] },
    });
  });
});

describe("loadPeer", () => {
  it("sets the state as not installed when the package itself cannot be found", async () => {
    const notInstalled: NodeJS.ErrnoException = new Error(
      "Cannot find package 'eslint' imported from /repo/x.ts",
    );
    notInstalled.code = "ERR_MODULE_NOT_FOUND";
    const request = {
      requirement: TWO_MAJORS,
      location: {
        installRoot: "/repo/tools/hone",
        installForm: "package" as const,
        locate: () => ({ outcome: "ok" as const, value: "/repo/node_modules/eslint/lib/api.js" }),
      },
      load: vi.fn<() => Promise<{ readonly version: string }>>().mockRejectedValue(notInstalled),
      versionOf: (peer: { readonly version: string }) => peer.version,
    };

    const loaded = await loadPeer(request);

    expect(loaded).toEqual({
      outcome: "failed",
      error: { kind: "peer-unavailable", state: { kind: "not-installed" } },
    });
  });

  it("sets the state as an unsupported version, holding the version found, when the installed version is outside the range", async () => {
    const request = {
      requirement: TWO_MAJORS,
      location: {
        installRoot: "/repo/tools/hone",
        installForm: "package" as const,
        locate: () => ({ outcome: "ok" as const, value: "/repo/node_modules/eslint/lib/api.js" }),
      },
      load: () => Promise.resolve({ version: "8.57.1" }),
      versionOf: (peer: { readonly version: string }) => peer.version,
    };

    const loaded = await loadPeer(request);

    expect(loaded).toEqual({
      outcome: "failed",
      error: {
        kind: "peer-unavailable",
        state: { kind: "unsupported-version", version: "8.57.1" },
      },
    });
  });

  it("sets the state as unloadable, holding the loader's message, when loading throws anything but the package missing", async () => {
    const dependencyMissing: NodeJS.ErrnoException = new Error(
      "Cannot find package 'espree' imported from /repo/x.ts",
    );
    dependencyMissing.code = "ERR_MODULE_NOT_FOUND";
    const request = {
      requirement: TWO_MAJORS,
      location: {
        installRoot: "/repo/tools/hone",
        installForm: "package" as const,
        locate: () => ({ outcome: "ok" as const, value: "/repo/node_modules/eslint/lib/api.js" }),
      },
      load: vi
        .fn<() => Promise<{ readonly version: string }>>()
        .mockRejectedValue(dependencyMissing),
      versionOf: (peer: { readonly version: string }) => peer.version,
    };

    const loaded = await loadPeer(request);

    expect(loaded).toEqual({
      outcome: "failed",
      error: {
        kind: "peer-unavailable",
        state: {
          kind: "unloadable",
          detail: "Cannot find package 'espree' imported from /repo/x.ts",
        },
      },
    });
  });

  it("sets the state as unloadable, holding the URL and why, when the package cannot be located", async () => {
    const request = {
      requirement: TWO_MAJORS,
      location: {
        installRoot: "/repo/tools/hone",
        installForm: "package" as const,
        locate: () => ({
          outcome: "failed" as const,
          error: {
            kind: "not-a-file-url" as const,
            url: "node:eslint",
            detail: "the text is not a file: URL",
          },
        }),
      },
      load: () => Promise.resolve({ version: "10.11.0" }),
      versionOf: (peer: { readonly version: string }) => peer.version,
    };

    const loaded = await loadPeer(request);

    expect(loaded).toEqual({
      outcome: "failed",
      error: {
        kind: "peer-unavailable",
        state: { kind: "unloadable", detail: "node:eslint (the text is not a file: URL)" },
      },
    });
  });
});

describe("createUnavailablePeer", () => {
  it("prints each state as the found text the report reads", () => {
    const states: readonly PeerState[] = [
      { kind: "not-installed" },
      { kind: "unsupported-version", version: "8.57.1" },
      { kind: "unloadable", detail: "no version export" },
    ];

    const peers = states.map((state) => createUnavailablePeer({ requirement: TWO_MAJORS, state }));

    expect(peers).toEqual([
      {
        packageName: "eslint",
        peer: "optional",
        supported: "^9.28.0 || ^10.0.0",
        found: "not installed",
      },
      { packageName: "eslint", peer: "optional", supported: "^9.28.0 || ^10.0.0", found: "8.57.1" },
      {
        packageName: "eslint",
        peer: "optional",
        supported: "^9.28.0 || ^10.0.0",
        found: "unloadable: no version export",
      },
    ]);
  });
});

describe("mapPeerFailureToRunnerFailure", () => {
  it("maps an unavailable peer to a toolchain-unavailable failure and passes a shadowed peer through", () => {
    const failures: readonly PeerFailure[] = [
      { kind: "peer-unavailable", state: { kind: "not-installed" } },
      {
        kind: "toolchain-shadowed",
        packageName: "eslint",
        location: "/repo/tools/hone/node_modules/eslint/lib/api.js",
        installRoot: "/repo/tools/hone",
      },
    ];

    const mapped = failures.map((failure) =>
      mapPeerFailureToRunnerFailure({ requirement: TWO_MAJORS, failure }),
    );

    expect(mapped).toEqual([
      {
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
      {
        kind: "toolchain-shadowed",
        packageName: "eslint",
        location: "/repo/tools/hone/node_modules/eslint/lib/api.js",
        installRoot: "/repo/tools/hone",
      },
    ]);
  });
});
