import { describe, expect, it, vi } from "vitest";

import type { ProcessPort } from "../../../src/application/ports/host/process-port.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import type { PackageBuilderPort } from "./package-builder-port.ts";
import { runBuildPackage, runPackageDeterminism, runPackPackage } from "./package-commands.ts";
import type { PackagePackerPort } from "./package-packer-port.ts";
import type { PackedBuildsComparisonPort } from "./packed-builds-comparison-port.ts";

describe("runBuildPackage", () => {
  it("builds the package root found from the module into dist and prints the file count", async () => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const build: PackageBuilderPort = {
      run: vi.fn<PackageBuilderPort["run"]>().mockResolvedValue({
        outcome: "ok",
        value: { outputRoot: "/package/dist", files: ["package.json", "src/hone.js"] },
      }),
    };

    await runBuildPackage({
      process: processPort,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      build,
      moduleUrl: "file:///package/delivery/packaging/building/build-package.ts",
    });
    const writes = vi.mocked(processPort.writeOut).mock.calls;
    const exits = vi.mocked(processPort.exitWith).mock.calls;
    const built = vi.mocked(build.run).mock.calls;

    expect({ writes, exits, built }).toEqual({
      writes: [[{ text: "build package: wrote 2 files to /package/dist\n" }]],
      exits: [[{ code: 0 }]],
      built: [[{ packageRoot: "/package", outputRoot: "/package/dist" }]],
    });
  });

  it("prints the build's failure and exits 1", async () => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };

    await runBuildPackage({
      process: processPort,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      build: {
        run: vi.fn<PackageBuilderPort["run"]>().mockResolvedValue({
          outcome: "failed",
          error: {
            kind: "file-step-failed",
            step: "read",
            path: "/package/pnpm-lock.yaml",
            detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
          },
        }),
      },
      moduleUrl: "file:///package/delivery/packaging/building/build-package.ts",
    });
    const writes = vi.mocked(processPort.writeOut).mock.calls;
    const exits = vi.mocked(processPort.exitWith).mock.calls;

    expect({ writes, exits }).toEqual({
      writes: [[{ text: "FAIL: read /package/pnpm-lock.yaml: ENOENT\n" }]],
      exits: [[{ code: 1 }]],
    });
  });

  it("fails naming a module that is not a file, building nothing", async () => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const run = vi.fn<PackageBuilderPort["run"]>();

    await runBuildPackage({
      process: processPort,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      build: { run },
      moduleUrl: "https://example.com/build-package.ts",
    });
    const writes = vi.mocked(processPort.writeOut).mock.calls;
    const exits = vi.mocked(processPort.exitWith).mock.calls;
    const built = run.mock.calls;

    expect({ writes, exits, built }).toEqual({
      writes: [[{ text: "FAIL: locate the package root: the text is not a file: URL\n" }]],
      exits: [[{ code: 1 }]],
      built: [],
    });
  });
});

describe("runPackPackage", () => {
  it("clears the artefacts folder, packs the dist build into it and prints the tarball", async () => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const removeTree = vi
      .fn<ScratchFilesPort["removeTree"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const packer: PackagePackerPort = {
      pack: vi.fn<PackagePackerPort["pack"]>().mockResolvedValue({
        outcome: "ok",
        value: {
          built: { outputRoot: "/package/dist", files: ["package.json"] },
          tarball: "/package/artefacts/hone-0.0.0.tgz",
        },
      }),
    };

    await runPackPackage({
      process: processPort,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: { removeTree },
      packer,
      moduleUrl: "file:///package/delivery/packaging/packing/pack-package.ts",
    });
    const writes = vi.mocked(processPort.writeOut).mock.calls;
    const exits = vi.mocked(processPort.exitWith).mock.calls;
    const cleared = removeTree.mock.calls;
    const packed = vi.mocked(packer.pack).mock.calls;

    expect({ writes, exits, cleared, packed }).toEqual({
      writes: [[{ text: "pack package: wrote /package/artefacts/hone-0.0.0.tgz\n" }]],
      exits: [[{ code: 0 }]],
      cleared: [[{ path: "/package/artefacts" }]],
      packed: [
        [
          {
            packageRoot: "/package",
            outputRoot: "/package/dist",
            packDestination: "/package/artefacts",
          },
        ],
      ],
    });
  });

  it("fails naming the artefacts folder it cannot clear, packing nothing", async () => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const pack = vi.fn<PackagePackerPort["pack"]>();

    await runPackPackage({
      process: processPort,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: {
        removeTree: vi.fn<ScratchFilesPort["removeTree"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "parser-text", parser: "node", text: "EBUSY" },
        }),
      },
      packer: { pack },
      moduleUrl: "file:///package/delivery/packaging/packing/pack-package.ts",
    });
    const writes = vi.mocked(processPort.writeOut).mock.calls;
    const exits = vi.mocked(processPort.exitWith).mock.calls;
    const packed = pack.mock.calls;

    expect({ writes, exits, packed }).toEqual({
      writes: [[{ text: "FAIL: clear /package/artefacts: EBUSY\n" }]],
      exits: [[{ code: 1 }]],
      packed: [],
    });
  });
});

describe("runPackageDeterminism", () => {
  it("hands the two packed builds to the comparison", async () => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const pack = vi
      .fn<PackagePackerPort["pack"]>()
      .mockResolvedValueOnce({
        outcome: "ok",
        value: { built: { outputRoot: "/tmp/d/first/package", files: [] }, tarball: "/1.tgz" },
      })
      .mockResolvedValueOnce({
        outcome: "ok",
        value: { built: { outputRoot: "/tmp/d/second/package", files: [] }, tarball: "/2.tgz" },
      });
    const compare = vi
      .fn<PackedBuildsComparisonPort["run"]>()
      .mockReturnValue({ outcome: "ok", value: "package determinism: pass" });

    await runPackageDeterminism({
      process: processPort,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: {
        createTemporaryDirectory: vi
          .fn<ScratchFilesPort["createTemporaryDirectory"]>()
          .mockReturnValue({ outcome: "ok", value: "/tmp/d" }),
        removeTree: vi
          .fn<ScratchFilesPort["removeTree"]>()
          .mockReturnValue({ outcome: "ok", value: null }),
      },
      packer: { pack },
      compare: { run: compare },
      moduleUrl: "file:///package/delivery/packaging/packing/check-package-determinism.ts",
    });
    const compared = compare.mock.calls;
    const writes = vi.mocked(processPort.writeOut).mock.calls;
    const exits = vi.mocked(processPort.exitWith).mock.calls;

    expect({ compared, writes, exits }).toEqual({
      compared: [
        [
          {
            first: { built: { outputRoot: "/tmp/d/first/package", files: [] }, tarball: "/1.tgz" },
            second: {
              built: { outputRoot: "/tmp/d/second/package", files: [] },
              tarball: "/2.tgz",
            },
          },
        ],
      ],
      writes: [[{ text: "package determinism: pass\n" }]],
      exits: [[{ code: 0 }]],
    });
  });

  it("packs the first and second builds into their own folders of the temporary root", async () => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const pack = vi.fn<PackagePackerPort["pack"]>().mockResolvedValue({
      outcome: "ok",
      value: { built: { outputRoot: "/tmp/d/package", files: [] }, tarball: "/d.tgz" },
    });

    await runPackageDeterminism({
      process: processPort,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: {
        createTemporaryDirectory: vi
          .fn<ScratchFilesPort["createTemporaryDirectory"]>()
          .mockReturnValue({ outcome: "ok", value: "/tmp/d" }),
        removeTree: vi
          .fn<ScratchFilesPort["removeTree"]>()
          .mockReturnValue({ outcome: "ok", value: null }),
      },
      packer: { pack },
      compare: {
        run: vi
          .fn<PackedBuildsComparisonPort["run"]>()
          .mockReturnValue({ outcome: "ok", value: "package determinism: pass" }),
      },
      moduleUrl: "file:///package/delivery/packaging/packing/check-package-determinism.ts",
    });
    const packed = pack.mock.calls;
    const exits = vi.mocked(processPort.exitWith).mock.calls;

    expect({ packed, exits }).toEqual({
      packed: [
        [
          {
            packageRoot: "/package",
            outputRoot: "/tmp/d/first/package",
            packDestination: "/tmp/d/first/tarball",
          },
        ],
        [
          {
            packageRoot: "/package",
            outputRoot: "/tmp/d/second/package",
            packDestination: "/tmp/d/second/tarball",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
  });

  it("prints a passing comparison, exits 0 and removes the temporary root", async () => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const removeTree = vi
      .fn<ScratchFilesPort["removeTree"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    await runPackageDeterminism({
      process: processPort,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: {
        createTemporaryDirectory: vi
          .fn<ScratchFilesPort["createTemporaryDirectory"]>()
          .mockReturnValue({ outcome: "ok", value: "/tmp/d" }),
        removeTree,
      },
      packer: {
        pack: vi.fn<PackagePackerPort["pack"]>().mockResolvedValue({
          outcome: "ok",
          value: { built: { outputRoot: "/tmp/d/package", files: [] }, tarball: "/d.tgz" },
        }),
      },
      compare: {
        run: vi
          .fn<PackedBuildsComparisonPort["run"]>()
          .mockReturnValue({ outcome: "ok", value: "package determinism: pass" }),
      },
      moduleUrl: "file:///package/delivery/packaging/packing/check-package-determinism.ts",
    });
    const writes = vi.mocked(processPort.writeOut).mock.calls;
    const exits = vi.mocked(processPort.exitWith).mock.calls;
    const removed = removeTree.mock.calls;

    expect({ writes, exits, removed }).toEqual({
      writes: [[{ text: "package determinism: pass\n" }]],
      exits: [[{ code: 0 }]],
      removed: [[{ path: "/tmp/d" }]],
    });
  });

  it("prints the comparison's failure and still removes the temporary root", async () => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const removeTree = vi
      .fn<ScratchFilesPort["removeTree"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    await runPackageDeterminism({
      process: processPort,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: {
        createTemporaryDirectory: vi
          .fn<ScratchFilesPort["createTemporaryDirectory"]>()
          .mockReturnValue({ outcome: "ok", value: "/tmp/d" }),
        removeTree,
      },
      packer: {
        pack: vi.fn<PackagePackerPort["pack"]>().mockResolvedValue({
          outcome: "ok",
          value: { built: { outputRoot: "/tmp/d/package", files: [] }, tarball: "/d.tgz" },
        }),
      },
      compare: {
        run: vi.fn<PackedBuildsComparisonPort["run"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "builds-differ", files: ["src/drifted-chunk.js"] },
        }),
      },
      moduleUrl: "file:///package/delivery/packaging/packing/check-package-determinism.ts",
    });
    const writes = vi.mocked(processPort.writeOut).mock.calls;
    const exits = vi.mocked(processPort.exitWith).mock.calls;
    const removed = removeTree.mock.calls;

    expect({ writes, exits, removed }).toEqual({
      writes: [[{ text: expect.stringMatching(/\bsrc\/drifted-chunk\.js\n$/u) }]],
      exits: [[{ code: 1 }]],
      removed: [[{ path: "/tmp/d" }]],
    });
  });

  it("stops at the first pack's failure, comparing nothing, and still removes the temporary root", async () => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const removeTree = vi
      .fn<ScratchFilesPort["removeTree"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const pack = vi.fn<PackagePackerPort["pack"]>().mockResolvedValue({
      outcome: "failed",
      error: { kind: "build-failed", failure: { kind: "bundle-failed", detail: "broken" } },
    });
    const compare = vi.fn<PackedBuildsComparisonPort["run"]>();

    await runPackageDeterminism({
      process: processPort,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: {
        createTemporaryDirectory: vi
          .fn<ScratchFilesPort["createTemporaryDirectory"]>()
          .mockReturnValue({ outcome: "ok", value: "/tmp/d" }),
        removeTree,
      },
      packer: { pack },
      compare: { run: compare },
      moduleUrl: "file:///package/delivery/packaging/packing/check-package-determinism.ts",
    });
    const writes = vi.mocked(processPort.writeOut).mock.calls;
    const exits = vi.mocked(processPort.exitWith).mock.calls;
    const packed = pack.mock.calls;
    const compared = compare.mock.calls;
    const removed = removeTree.mock.calls;

    expect({ writes, exits, packed, compared, removed }).toEqual({
      writes: [[{ text: "FAIL: bundle: broken\n" }]],
      exits: [[{ code: 1 }]],
      packed: [
        [
          {
            packageRoot: "/package",
            outputRoot: "/tmp/d/first/package",
            packDestination: "/tmp/d/first/tarball",
          },
        ],
      ],
      compared: [],
      removed: [[{ path: "/tmp/d" }]],
    });
  });

  it("fails naming the temporary root it cannot remove after a pass", async () => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };

    await runPackageDeterminism({
      process: processPort,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: {
        createTemporaryDirectory: vi
          .fn<ScratchFilesPort["createTemporaryDirectory"]>()
          .mockReturnValue({ outcome: "ok", value: "/tmp/d" }),
        removeTree: vi.fn<ScratchFilesPort["removeTree"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "parser-text", parser: "node", text: "EBUSY" },
        }),
      },
      packer: {
        pack: vi.fn<PackagePackerPort["pack"]>().mockResolvedValue({
          outcome: "ok",
          value: { built: { outputRoot: "/tmp/d/package", files: [] }, tarball: "/d.tgz" },
        }),
      },
      compare: {
        run: vi
          .fn<PackedBuildsComparisonPort["run"]>()
          .mockReturnValue({ outcome: "ok", value: "package determinism: pass" }),
      },
      moduleUrl: "file:///package/delivery/packaging/packing/check-package-determinism.ts",
    });
    const writes = vi.mocked(processPort.writeOut).mock.calls;
    const exits = vi.mocked(processPort.exitWith).mock.calls;

    expect({ writes, exits }).toEqual({
      writes: [[{ text: "FAIL: remove /tmp/d: EBUSY\n" }]],
      exits: [[{ code: 1 }]],
    });
  });

  it("fails naming a temporary root it cannot create, packing nothing", async () => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const pack = vi.fn<PackagePackerPort["pack"]>();
    const removeTree = vi.fn<ScratchFilesPort["removeTree"]>();

    await runPackageDeterminism({
      process: processPort,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: {
        createTemporaryDirectory: vi
          .fn<ScratchFilesPort["createTemporaryDirectory"]>()
          .mockReturnValue({
            outcome: "failed",
            error: { kind: "parser-text", parser: "node", text: "ENOSPC" },
          }),
        removeTree,
      },
      packer: { pack },
      compare: { run: vi.fn<PackedBuildsComparisonPort["run"]>() },
      moduleUrl: "file:///package/delivery/packaging/packing/check-package-determinism.ts",
    });
    const writes = vi.mocked(processPort.writeOut).mock.calls;
    const exits = vi.mocked(processPort.exitWith).mock.calls;
    const packed = pack.mock.calls;
    const removed = removeTree.mock.calls;

    expect({ writes, exits, packed, removed }).toEqual({
      writes: [[{ text: "FAIL: create a temporary root: ENOSPC\n" }]],
      exits: [[{ code: 1 }]],
      packed: [],
      removed: [],
    });
  });
});
