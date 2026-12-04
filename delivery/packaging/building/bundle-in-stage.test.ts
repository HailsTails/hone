import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { bundleInStage } from "./bundle-in-stage.ts";
import type { BundlerPort } from "./esbuild-bundler-port.ts";
import { mapCopiedEntryToDisposition } from "./staged-entry.ts";

describe("bundleInStage", () => {
  it("copies src and rules and the manifest files into the stage, leaving tests and installed packages out", async () => {
    const copyTree = vi
      .fn<ScratchFilesPort["copyTree"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });

    const bundled = await bundleInStage({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{}" }),
          write,
        },
        scratch: {
          createTemporaryDirectory: vi
            .fn<ScratchFilesPort["createTemporaryDirectory"]>()
            .mockReturnValue({ outcome: "ok", value: "/tmp/stage" }),
          copyTree,
          removeTree: vi
            .fn<ScratchFilesPort["removeTree"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
        },
        bundler: {
          bundle: vi
            .fn<BundlerPort["bundle"]>()
            .mockResolvedValue({ outcome: "ok", value: { outputs: [], packageRoots: [] } }),
        },
      },
      packageRoot: "/package",
      entryPoints: ["src/hone.ts"],
      external: [],
    });

    expect({ bundled, copied: copyTree.mock.calls, written: write.mock.calls }).toEqual({
      bundled: { outcome: "ok", value: { outputs: [], packageRoots: [] } },
      copied: [
        [
          {
            from: "/package/src",
            to: "/tmp/stage/source/src",
            disposition: mapCopiedEntryToDisposition,
          },
        ],
        [
          {
            from: "/package/rules",
            to: "/tmp/stage/source/rules",
            disposition: mapCopiedEntryToDisposition,
          },
        ],
      ],
      written: [
        [{ path: "/tmp/stage/source/package.json", text: "{}" }],
        [{ path: "/tmp/stage/source/tsconfig.json", text: "{}" }],
        [{ path: "/tmp/stage/source/tsconfig.base.json", text: "{}" }],
      ],
    });
  });

  it("bundles the entries from the stage with the externals for the shipped node, then removes the stage", async () => {
    const bundle = vi
      .fn<BundlerPort["bundle"]>()
      .mockResolvedValue({ outcome: "ok", value: { outputs: [], packageRoots: ["x"] } });
    const removeTree = vi
      .fn<ScratchFilesPort["removeTree"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const bundled = await bundleInStage({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{}" }),
          write: vi
            .fn<FileTextPort["write"]>()
            .mockReturnValue({ outcome: "ok", value: undefined }),
        },
        scratch: {
          createTemporaryDirectory: vi
            .fn<ScratchFilesPort["createTemporaryDirectory"]>()
            .mockReturnValue({ outcome: "ok", value: "/tmp/stage" }),
          copyTree: vi
            .fn<ScratchFilesPort["copyTree"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
          removeTree,
        },
        bundler: { bundle },
      },
      packageRoot: "/package",
      entryPoints: ["src/hone.ts"],
      external: ["zod", "zod/*"],
    });

    expect({ bundled, bundles: bundle.mock.calls, removed: removeTree.mock.calls }).toEqual({
      bundled: { outcome: "ok", value: { outputs: [], packageRoots: ["x"] } },
      bundles: [
        [
          {
            sourceRoot: "/tmp/stage/source",
            entryPoints: ["src/hone.ts"],
            external: ["zod", "zod/*"],
            target: "node22.18",
          },
        ],
      ],
      removed: [[{ path: "/tmp/stage" }]],
    });
  });

  it("fails with the bundler's detail and still removes the stage", async () => {
    const removeTree = vi
      .fn<ScratchFilesPort["removeTree"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const bundled = await bundleInStage({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{}" }),
          write: vi
            .fn<FileTextPort["write"]>()
            .mockReturnValue({ outcome: "ok", value: undefined }),
        },
        scratch: {
          createTemporaryDirectory: vi
            .fn<ScratchFilesPort["createTemporaryDirectory"]>()
            .mockReturnValue({ outcome: "ok", value: "/tmp/stage" }),
          copyTree: vi
            .fn<ScratchFilesPort["copyTree"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
          removeTree,
        },
        bundler: {
          bundle: vi.fn<BundlerPort["bundle"]>().mockResolvedValue({
            outcome: "failed",
            error: { kind: "bundle-failed", detail: 'Could not resolve "x"' },
          }),
        },
      },
      packageRoot: "/package",
      entryPoints: ["src/hone.ts"],
      external: [],
    });

    expect({ bundled, removed: removeTree.mock.calls }).toEqual({
      bundled: { outcome: "failed", error: 'FAIL: bundle: Could not resolve "x"' },
      removed: [[{ path: "/tmp/stage" }]],
    });
  });

  it("fails naming the stage it cannot remove after a bundle", async () => {
    const bundled = await bundleInStage({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{}" }),
          write: vi
            .fn<FileTextPort["write"]>()
            .mockReturnValue({ outcome: "ok", value: undefined }),
        },
        scratch: {
          createTemporaryDirectory: vi
            .fn<ScratchFilesPort["createTemporaryDirectory"]>()
            .mockReturnValue({ outcome: "ok", value: "/tmp/stage" }),
          copyTree: vi
            .fn<ScratchFilesPort["copyTree"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
          removeTree: vi.fn<ScratchFilesPort["removeTree"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "effect-failed", detail: "EBUSY" },
          }),
        },
        bundler: {
          bundle: vi
            .fn<BundlerPort["bundle"]>()
            .mockResolvedValue({ outcome: "ok", value: { outputs: [], packageRoots: [] } }),
        },
      },
      packageRoot: "/package",
      entryPoints: ["src/hone.ts"],
      external: [],
    });

    expect(bundled).toEqual({ outcome: "failed", error: "FAIL: remove /tmp/stage: EBUSY" });
  });
});
