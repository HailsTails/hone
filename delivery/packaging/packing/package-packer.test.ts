import { describe, expect, it, vi } from "vitest";

import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { CommandRunPort } from "../../install-proof/command-run-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import type { PackageBuilderPort } from "./package-builder-port.ts";
import { createPackagePacker } from "./package-packer.ts";

describe("createPackagePacker", () => {
  it("builds into the output root, packs that build with npm into the destination, and names the build and the one tarball", async () => {
    const build: PackageBuilderPort = {
      run: vi.fn<PackageBuilderPort["run"]>().mockResolvedValue({
        outcome: "ok",
        value: { outputRoot: "/work/build", files: ["package.json"] },
      }),
    };
    const commands: CommandRunPort = {
      run: vi
        .fn<CommandRunPort["run"]>()
        .mockReturnValue({ outcome: "exited", exitCode: 0, output: "" }),
    };
    const packer = createPackagePacker({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: {
        makeDirectory: vi
          .fn<ScratchFilesPort["makeDirectory"]>()
          .mockReturnValue({ outcome: "ok", value: null }),
        listTree: vi.fn<ScratchFilesPort["listTree"]>().mockReturnValue({
          outcome: "ok",
          value: [{ path: "hone-0.0.0.tgz", name: "hone-0.0.0.tgz", entryKind: "file" }],
        }),
      },
      commands,
      build,
    });

    const packed = await packer.pack({
      packageRoot: "/package",
      outputRoot: "/work/build",
      packDestination: "/work/tarball",
    });
    const built = vi.mocked(build.run).mock.calls;
    const runs = vi.mocked(commands.run).mock.calls;

    expect({ packed, built, runs }).toEqual({
      packed: {
        outcome: "ok",
        value: {
          built: { outputRoot: "/work/build", files: ["package.json"] },
          tarball: "/work/tarball/hone-0.0.0.tgz",
        },
      },
      built: [[{ packageRoot: "/package", outputRoot: "/work/build" }]],
      runs: [
        [
          {
            command: "npm",
            arguments: [
              "pack",
              "--ignore-scripts",
              "--pack-destination",
              "/work/tarball",
              "/work/build",
            ],
            directory: "/package",
          },
        ],
      ],
    });
  });

  it("fails with the build's failure, making and running nothing", async () => {
    const makeDirectory = vi.fn<ScratchFilesPort["makeDirectory"]>();
    const run = vi.fn<CommandRunPort["run"]>();
    const packer = createPackagePacker({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: { makeDirectory, listTree: vi.fn<ScratchFilesPort["listTree"]>() },
      commands: { run },
      build: {
        run: vi.fn<PackageBuilderPort["run"]>().mockResolvedValue({
          outcome: "failed",
          error: { kind: "bundle-failed", detail: "broken" },
        }),
      },
    });

    const packed = await packer.pack({
      packageRoot: "/package",
      outputRoot: "/work/build",
      packDestination: "/work/tarball",
    });

    expect({ packed, made: makeDirectory.mock.calls, runs: run.mock.calls }).toEqual({
      packed: {
        outcome: "failed",
        error: { kind: "build-failed", failure: { kind: "bundle-failed", detail: "broken" } },
      },
      made: [],
      runs: [],
    });
  });

  it("fails naming the destination it cannot create, running no command", async () => {
    const run = vi.fn<CommandRunPort["run"]>();
    const packer = createPackagePacker({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: {
        makeDirectory: vi.fn<ScratchFilesPort["makeDirectory"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "parser-text", parser: "node", text: "EACCES" },
        }),
        listTree: vi.fn<ScratchFilesPort["listTree"]>(),
      },
      commands: { run },
      build: {
        run: vi.fn<PackageBuilderPort["run"]>().mockResolvedValue({
          outcome: "ok",
          value: { outputRoot: "/work/build", files: ["package.json"] },
        }),
      },
    });

    const packed = await packer.pack({
      packageRoot: "/package",
      outputRoot: "/work/build",
      packDestination: "/work/tarball",
    });

    expect({ packed, runs: run.mock.calls }).toEqual({
      packed: {
        outcome: "failed",
        error: {
          kind: "pack-destination-uncreatable",
          path: "/work/tarball",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
      runs: [],
    });
  });

  it("fails with npm's output when npm pack does not succeed, listing nothing", async () => {
    const listTree = vi.fn<ScratchFilesPort["listTree"]>();
    const packer = createPackagePacker({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: {
        makeDirectory: vi
          .fn<ScratchFilesPort["makeDirectory"]>()
          .mockReturnValue({ outcome: "ok", value: null }),
        listTree,
      },
      commands: {
        run: vi
          .fn<CommandRunPort["run"]>()
          .mockReturnValue({ outcome: "exited", exitCode: 1, output: "npm ERR! pack" }),
      },
      build: {
        run: vi.fn<PackageBuilderPort["run"]>().mockResolvedValue({
          outcome: "ok",
          value: { outputRoot: "/work/build", files: ["package.json"] },
        }),
      },
    });

    const packed = await packer.pack({
      packageRoot: "/package",
      outputRoot: "/work/build",
      packDestination: "/work/tarball",
    });

    expect({ packed, listed: listTree.mock.calls }).toEqual({
      packed: {
        outcome: "failed",
        error: {
          kind: "npm-pack-failed",
          outputRoot: "/work/build",
          run: { outcome: "exited", exitCode: 1, output: "npm ERR! pack" },
        },
      },
      listed: [],
    });
  });

  it("fails naming how many tarballs npm left when it is not one", async () => {
    const packer = createPackagePacker({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      scratch: {
        makeDirectory: vi
          .fn<ScratchFilesPort["makeDirectory"]>()
          .mockReturnValue({ outcome: "ok", value: null }),
        listTree: vi.fn<ScratchFilesPort["listTree"]>().mockReturnValue({
          outcome: "ok",
          value: [
            { path: "hone-0.0.0.tgz", name: "hone-0.0.0.tgz", entryKind: "file" },
            { path: "hone-0.0.1.tgz", name: "hone-0.0.1.tgz", entryKind: "file" },
          ],
        }),
      },
      commands: {
        run: vi
          .fn<CommandRunPort["run"]>()
          .mockReturnValue({ outcome: "exited", exitCode: 0, output: "" }),
      },
      build: {
        run: vi.fn<PackageBuilderPort["run"]>().mockResolvedValue({
          outcome: "ok",
          value: { outputRoot: "/work/build", files: ["package.json"] },
        }),
      },
    });

    const packed = await packer.pack({
      packageRoot: "/package",
      outputRoot: "/work/build",
      packDestination: "/work/tarball",
    });

    expect(packed).toEqual({
      outcome: "failed",
      error: { kind: "tarballs-not-one", destination: "/work/tarball", count: 2 },
    });
  });
});
