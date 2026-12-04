import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import type { BundlerPort } from "../building/esbuild-bundler-port.ts";
import type { DeclarationPort } from "../type-declarations/package-declarations.ts";
import { createPackageBuilder, createPackageDoers } from "./package-builder.ts";

describe("createPackageDoers", () => {
  it("binds the source to the scratch files it lists the package from", async () => {
    const listTree = vi.fn<ScratchFilesPort["listTree"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "effect-failed", detail: "unlistable" },
    });

    const source = createPackageDoers({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi.fn<FileTextPort["read"]>(),
          exists: vi.fn<FileTextPort["exists"]>(),
          write: vi.fn<FileTextPort["write"]>(),
        },
        scratch: {
          createTemporaryDirectory: vi.fn<ScratchFilesPort["createTemporaryDirectory"]>(),
          removeTree: vi.fn<ScratchFilesPort["removeTree"]>(),
          makeDirectory: vi.fn<ScratchFilesPort["makeDirectory"]>(),
          copyTree: vi.fn<ScratchFilesPort["copyTree"]>(),
          listTree,
          digestOf: vi.fn<ScratchFilesPort["digestOf"]>(),
          realPathOf: vi.fn<ScratchFilesPort["realPathOf"]>(),
        },
        bundler: { bundle: vi.fn<BundlerPort["bundle"]>() },
        declarations: { emit: vi.fn<DeclarationPort["emit"]>() },
      },
    }).source.read({ packageRoot: "/package" });

    expect({ source, calls: listTree.mock.calls }).toEqual({
      source: { outcome: "failed", error: "FAIL: list src: unlistable" },
      calls: [[{ path: "/package/src" }]],
    });
  });

  it("binds the bundler to the scratch files it stages the source in", async () => {
    const createTemporaryDirectory = vi
      .fn<ScratchFilesPort["createTemporaryDirectory"]>()
      .mockReturnValue({ outcome: "failed", error: { kind: "effect-failed", detail: "no space" } });

    const bundled = await createPackageDoers({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi.fn<FileTextPort["read"]>(),
          exists: vi.fn<FileTextPort["exists"]>(),
          write: vi.fn<FileTextPort["write"]>(),
        },
        scratch: {
          createTemporaryDirectory,
          removeTree: vi.fn<ScratchFilesPort["removeTree"]>(),
          makeDirectory: vi.fn<ScratchFilesPort["makeDirectory"]>(),
          copyTree: vi.fn<ScratchFilesPort["copyTree"]>(),
          listTree: vi.fn<ScratchFilesPort["listTree"]>(),
          digestOf: vi.fn<ScratchFilesPort["digestOf"]>(),
          realPathOf: vi.fn<ScratchFilesPort["realPathOf"]>(),
        },
        bundler: { bundle: vi.fn<BundlerPort["bundle"]>() },
        declarations: { emit: vi.fn<DeclarationPort["emit"]>() },
      },
    }).bundler.bundle({ packageRoot: "/package", entryPoints: ["src/hone.ts"], external: [] });

    expect({ bundled, calls: createTemporaryDirectory.mock.calls }).toEqual({
      bundled: { outcome: "failed", error: "FAIL: create the bundling stage: no space" },
      calls: [[{ prefix: "hailstails-hone-package-stage-" }]],
    });
  });

  it("binds the catalogue pages to the path the package root resolves through", async () => {
    const resolve = vi.fn<PathPort["resolve"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "working-directory-unusable", path: "/package" },
    });

    const pages = createPackageDoers({
      ports: {
        path: { ...createPathPort({ flavour: "posix", workingDirectory: () => "/" }), resolve },
        fileText: {
          read: vi.fn<FileTextPort["read"]>(),
          exists: vi.fn<FileTextPort["exists"]>(),
          write: vi.fn<FileTextPort["write"]>(),
        },
        scratch: {
          createTemporaryDirectory: vi.fn<ScratchFilesPort["createTemporaryDirectory"]>(),
          removeTree: vi.fn<ScratchFilesPort["removeTree"]>(),
          makeDirectory: vi.fn<ScratchFilesPort["makeDirectory"]>(),
          copyTree: vi.fn<ScratchFilesPort["copyTree"]>(),
          listTree: vi.fn<ScratchFilesPort["listTree"]>(),
          digestOf: vi.fn<ScratchFilesPort["digestOf"]>(),
          realPathOf: vi.fn<ScratchFilesPort["realPathOf"]>(),
        },
        bundler: { bundle: vi.fn<BundlerPort["bundle"]>() },
        declarations: { emit: vi.fn<DeclarationPort["emit"]>() },
      },
    }).pages.render({ packageRoot: "/package", copied: [] });

    expect({ pages, calls: resolve.mock.calls }).toEqual({
      pages: { outcome: "failed", error: "FAIL: resolve the package root: /package" },
      calls: [[{ path: "/package" }]],
    });
  });

  it("binds the declarations to the declaration port, emitting the entries' sources from the package root", async () => {
    const emit = vi.fn<DeclarationPort["emit"]>().mockResolvedValue({
      outcome: "failed",
      error: { kind: "declarations-failed", detail: "no program" },
    });

    const declarations = await createPackageDoers({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi.fn<FileTextPort["read"]>(),
          exists: vi.fn<FileTextPort["exists"]>(),
          write: vi.fn<FileTextPort["write"]>(),
        },
        scratch: {
          createTemporaryDirectory: vi.fn<ScratchFilesPort["createTemporaryDirectory"]>(),
          removeTree: vi.fn<ScratchFilesPort["removeTree"]>(),
          makeDirectory: vi.fn<ScratchFilesPort["makeDirectory"]>(),
          copyTree: vi.fn<ScratchFilesPort["copyTree"]>(),
          listTree: vi.fn<ScratchFilesPort["listTree"]>(),
          digestOf: vi.fn<ScratchFilesPort["digestOf"]>(),
          realPathOf: vi.fn<ScratchFilesPort["realPathOf"]>(),
        },
        bundler: { bundle: vi.fn<BundlerPort["bundle"]>() },
        declarations: { emit },
      },
    }).declarations.emit({
      packageRoot: "/package",
      entries: [{ subpath: "testing", source: "src/testing.ts" }],
      requiredPeers: [],
    });

    expect({ declarations, calls: emit.mock.calls }).toEqual({
      declarations: { outcome: "failed", error: "FAIL: emit declarations: no program" },
      calls: [[{ sourceRoot: "/package", entryPoints: ["src/testing.ts"] }]],
    });
  });

  it("binds the writer to the scratch files it clears the output root with", async () => {
    const removeTree = vi
      .fn<ScratchFilesPort["removeTree"]>()
      .mockReturnValue({ outcome: "failed", error: { kind: "effect-failed", detail: "busy" } });

    const written = createPackageDoers({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi.fn<FileTextPort["read"]>(),
          exists: vi.fn<FileTextPort["exists"]>(),
          write: vi.fn<FileTextPort["write"]>(),
        },
        scratch: {
          createTemporaryDirectory: vi.fn<ScratchFilesPort["createTemporaryDirectory"]>(),
          removeTree,
          makeDirectory: vi.fn<ScratchFilesPort["makeDirectory"]>(),
          copyTree: vi.fn<ScratchFilesPort["copyTree"]>(),
          listTree: vi.fn<ScratchFilesPort["listTree"]>(),
          digestOf: vi.fn<ScratchFilesPort["digestOf"]>(),
          realPathOf: vi.fn<ScratchFilesPort["realPathOf"]>(),
        },
        bundler: { bundle: vi.fn<BundlerPort["bundle"]>() },
        declarations: { emit: vi.fn<DeclarationPort["emit"]>() },
      },
    }).writer.write({ outputRoot: "/out", files: [] });

    expect({ written, calls: removeTree.mock.calls }).toEqual({
      written: { outcome: "failed", error: "FAIL: clear /out: busy" },
      calls: [[{ path: "/out" }]],
    });
  });
});

describe("createPackageBuilder", () => {
  it("runs the build with the doers bound to its ports from the package root", async () => {
    const listTree = vi.fn<ScratchFilesPort["listTree"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "effect-failed", detail: "unlistable" },
    });

    const built = await createPackageBuilder({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi.fn<FileTextPort["read"]>(),
          exists: vi.fn<FileTextPort["exists"]>(),
          write: vi.fn<FileTextPort["write"]>(),
        },
        scratch: {
          createTemporaryDirectory: vi.fn<ScratchFilesPort["createTemporaryDirectory"]>(),
          removeTree: vi.fn<ScratchFilesPort["removeTree"]>(),
          makeDirectory: vi.fn<ScratchFilesPort["makeDirectory"]>(),
          copyTree: vi.fn<ScratchFilesPort["copyTree"]>(),
          listTree,
          digestOf: vi.fn<ScratchFilesPort["digestOf"]>(),
          realPathOf: vi.fn<ScratchFilesPort["realPathOf"]>(),
        },
        bundler: { bundle: vi.fn<BundlerPort["bundle"]>() },
        declarations: { emit: vi.fn<DeclarationPort["emit"]>() },
      },
      publicEntries: [],
    }).run({ packageRoot: "/package", outputRoot: "/out" });

    expect({ built, calls: listTree.mock.calls }).toEqual({
      built: { outcome: "failed", error: "FAIL: list src: unlistable" },
      calls: [[{ path: "/package/src" }]],
    });
  });
});
