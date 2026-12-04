import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { writePackage } from "./write-package.ts";

describe("writePackage", () => {
  it("clears the output root, then writes exactly the files it is given into their folders", () => {
    const removeTree = vi
      .fn<ScratchFilesPort["removeTree"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const makeDirectory = vi
      .fn<ScratchFilesPort["makeDirectory"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });

    const built = writePackage({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: { write },
        scratch: { removeTree, makeDirectory },
      },
      outputRoot: "/out",
      files: [
        { path: "src/hone.js", text: "await run();\n" },
        { path: "package.json", text: "{}\n" },
      ],
    });

    expect({
      built,
      cleared: removeTree.mock.calls,
      made: makeDirectory.mock.calls,
      written: write.mock.calls,
    }).toEqual({
      built: {
        outcome: "ok",
        value: { outputRoot: "/out", files: ["package.json", "src/hone.js"] },
      },
      cleared: [[{ path: "/out" }]],
      made: [[{ path: "/out/src" }], [{ path: "/out" }]],
      written: [
        [{ path: "/out/src/hone.js", text: "await run();\n" }],
        [{ path: "/out/package.json", text: "{}\n" }],
      ],
    });
  });

  it("fails naming the output root it cannot clear, writing nothing", () => {
    const write = vi.fn<FileTextPort["write"]>();

    const built = writePackage({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: { write },
        scratch: {
          removeTree: vi.fn<ScratchFilesPort["removeTree"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "effect-failed", detail: "EBUSY" },
          }),
          makeDirectory: vi.fn<ScratchFilesPort["makeDirectory"]>(),
        },
      },
      outputRoot: "/out",
      files: [{ path: "package.json", text: "{}\n" }],
    });

    expect({ built, written: write.mock.calls }).toEqual({
      built: { outcome: "failed", error: "FAIL: clear /out: EBUSY" },
      written: [],
    });
  });

  it("fails naming a file whose folder it cannot create, writing nothing", () => {
    const write = vi.fn<FileTextPort["write"]>();

    const built = writePackage({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: { write },
        scratch: {
          removeTree: vi
            .fn<ScratchFilesPort["removeTree"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
          makeDirectory: vi.fn<ScratchFilesPort["makeDirectory"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "effect-failed", detail: "EACCES" },
          }),
        },
      },
      outputRoot: "/out",
      files: [{ path: "src/hone.js", text: "await run();\n" }],
    });

    expect({ built, written: write.mock.calls }).toEqual({
      built: { outcome: "failed", error: "FAIL: create the folder of src/hone.js: EACCES" },
      written: [],
    });
  });

  it("fails naming a file it cannot write", () => {
    const built = writePackage({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          write: vi.fn<FileTextPort["write"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "unwritable", path: "/out/package.json", detail: "EROFS" },
          }),
        },
        scratch: {
          removeTree: vi
            .fn<ScratchFilesPort["removeTree"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
          makeDirectory: vi
            .fn<ScratchFilesPort["makeDirectory"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
        },
      },
      outputRoot: "/out",
      files: [{ path: "package.json", text: "{}\n" }],
    });

    expect(built).toEqual({ outcome: "failed", error: "FAIL: write package.json: EROFS" });
  });
});
