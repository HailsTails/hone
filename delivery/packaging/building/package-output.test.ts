import { describe, expect, it, vi } from "vitest";

import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { type PackageOutputPorts, writePackageOutput } from "./package-output.ts";

describe("writePackageOutput", () => {
  it("clears the output root, then writes each file in its own folder beneath it, listing them in order", () => {
    const clearOutput = vi
      .fn<PackageOutputPorts["clearOutput"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const makeOutputFolder = vi
      .fn<PackageOutputPorts["makeOutputFolder"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const writeOutput = vi
      .fn<PackageOutputPorts["writeOutput"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });

    const written = writePackageOutput({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        clearOutput,
        makeOutputFolder,
        writeOutput,
        outputRoot: "/out",
      },
      files: [
        { path: "src/hone.js", text: "run();\n" },
        { path: "README.md", text: "# Hone\n" },
      ],
    });

    expect({
      written,
      cleared: clearOutput.mock.calls,
      folders: makeOutputFolder.mock.calls,
      writes: writeOutput.mock.calls,
      clearedFirst:
        clearOutput.mock.invocationCallOrder[0] < writeOutput.mock.invocationCallOrder[0],
    }).toEqual({
      written: {
        outcome: "ok",
        value: { outputRoot: "/out", files: ["README.md", "src/hone.js"] },
      },
      cleared: [[{ path: "/out" }]],
      folders: [[{ path: "/out/src" }], [{ path: "/out" }]],
      writes: [
        [{ path: "/out/src/hone.js", text: "run();\n" }],
        [{ path: "/out/README.md", text: "# Hone\n" }],
      ],
      clearedFirst: true,
    });
  });

  it("fails naming the file it could not write", () => {
    const writeOutput = vi.fn<PackageOutputPorts["writeOutput"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unwritable",
        path: "/out/src/hone.js",
        detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
      },
    });

    const written = writePackageOutput({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        clearOutput: () => ({ outcome: "ok", value: null }),
        makeOutputFolder: () => ({ outcome: "ok", value: null }),
        writeOutput,
        outputRoot: "/out",
      },
      files: [{ path: "src/hone.js", text: "run();\n" }],
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        kind: "file-step-failed",
        step: "write",
        path: "src/hone.js",
        detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
      },
    });
  });

  it("fails naming the file whose folder it could not create, writing nothing", () => {
    const writeOutput = vi.fn<PackageOutputPorts["writeOutput"]>();

    const written = writePackageOutput({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        clearOutput: () => ({ outcome: "ok", value: null }),
        makeOutputFolder: () => ({
          outcome: "failed",
          error: { kind: "parser-text", parser: "node", text: "EEXIST" },
        }),
        writeOutput,
        outputRoot: "/out",
      },
      files: [{ path: "src/hone.js", text: "run();\n" }],
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        kind: "file-step-failed",
        step: "create-folder",
        path: "src/hone.js",
        detail: { kind: "parser-text", parser: "node", text: "EEXIST" },
      },
    });
    expect(writeOutput).not.toHaveBeenCalled();
  });

  it("fails naming the output root it could not clear, writing nothing", () => {
    const writeOutput = vi
      .fn<PackageOutputPorts["writeOutput"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });

    const written = writePackageOutput({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        clearOutput: () => ({
          outcome: "failed",
          error: { kind: "parser-text", parser: "node", text: "EBUSY" },
        }),
        makeOutputFolder: () => ({ outcome: "ok", value: null }),
        writeOutput,
        outputRoot: "/out",
      },
      files: [{ path: "src/hone.js", text: "run();\n" }],
    });

    expect({ written, writes: writeOutput.mock.calls }).toEqual({
      written: {
        outcome: "failed",
        error: {
          kind: "file-step-failed",
          step: "clear",
          path: "/out",
          detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        },
      },
      writes: [],
    });
  });
});
