import { describe, expect, it, vi } from "vitest";

import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { createPackageManifestPort, type ResolveModule } from "./package-manifest-port.ts";

describe("createPackageManifestPort read", () => {
  it("resolves the package's manifest from the folder's own manifest and returns the resolved path", () => {
    const join = vi.fn<PathPort["join"]>().mockReturnValue("/repo/src/package.json");
    const resolve = vi.fn<ResolveModule>().mockReturnValue("/repo/node_modules/zod/package.json");
    const manifests = createPackageManifestPort({ path: { join }, resolve });

    const located = manifests.read({ packageName: "zod", folder: "/repo/src" });

    expect({ located, joined: join.mock.calls, resolved: resolve.mock.calls }).toEqual({
      located: { outcome: "ok", value: "/repo/node_modules/zod/package.json" },
      joined: [[{ segments: ["/repo/src", "package.json"] }]],
      resolved: [[{ from: "/repo/src/package.json", specifier: "zod/package.json" }]],
    });
  });

  it("carries the resolver's error message as an unresolved manifest", () => {
    const manifests = createPackageManifestPort({
      path: { join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/package.json") },
      resolve: vi
        .fn<ResolveModule>()
        .mockThrow(new Error("Cannot find module 'absent/package.json'")),
    });

    const located = manifests.read({ packageName: "absent", folder: "/repo" });

    expect(located).toEqual({
      outcome: "failed",
      error: {
        kind: "package-manifest-unresolved",
        detail: {
          kind: "parser-text",
          parser: "node",
          text: "Cannot find module 'absent/package.json'",
        },
      },
    });
  });

  it("carries a thrown value that is not an error as its text", () => {
    const manifests = createPackageManifestPort({
      path: { join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/package.json") },
      resolve: vi.fn<ResolveModule>().mockThrow("resolver gave up"),
    });

    const located = manifests.read({ packageName: "absent", folder: "/repo" });

    expect(located).toEqual({
      outcome: "failed",
      error: {
        kind: "package-manifest-unresolved",
        detail: { kind: "parser-text", parser: "node", text: "resolver gave up" },
      },
    });
  });
});
