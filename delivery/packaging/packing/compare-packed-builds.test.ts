import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { comparePackedBuilds } from "./compare-packed-builds.ts";

describe("comparePackedBuilds", () => {
  it("passes when every built file and the packed tarballs are identical", () => {
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "await run();\n" });
    const digestOf = vi
      .fn<ScratchFilesPort["digestOf"]>()
      .mockReturnValue({ outcome: "ok", value: "digest" });

    const compared = comparePackedBuilds({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: { read },
        scratch: { digestOf },
      },
      first: { built: { outputRoot: "/first", files: ["src/hone.js"] }, tarball: "/first.tgz" },
      second: { built: { outputRoot: "/second", files: ["src/hone.js"] }, tarball: "/second.tgz" },
    });

    expect({ compared, read: read.mock.calls, digested: digestOf.mock.calls }).toEqual({
      compared: {
        outcome: "ok",
        value:
          "package determinism: pass, 1 files and the packed tarball byte-identical across two builds",
      },
      read: [[{ path: "/first/src/hone.js" }], [{ path: "/second/src/hone.js" }]],
      digested: [[{ path: "/first.tgz" }], [{ path: "/second.tgz" }]],
    });
  });

  it("fails naming each file the two builds wrote differently", () => {
    const compared = comparePackedBuilds({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValueOnce({ outcome: "ok", value: "{}\n" })
            .mockReturnValueOnce({ outcome: "ok", value: "{}\n" })
            .mockReturnValueOnce({ outcome: "ok", value: "await run();\n" })
            .mockReturnValueOnce({ outcome: "ok", value: "drifted\n" }),
        },
        scratch: {
          digestOf: vi
            .fn<ScratchFilesPort["digestOf"]>()
            .mockReturnValue({ outcome: "ok", value: "digest" }),
        },
      },
      first: {
        built: { outputRoot: "/first", files: ["package.json", "src/hone.js"] },
        tarball: "/first.tgz",
      },
      second: {
        built: { outputRoot: "/second", files: ["package.json", "src/hone.js"] },
        tarball: "/second.tgz",
      },
    });

    expect(compared).toEqual({
      outcome: "failed",
      error: "FAIL: package determinism: two builds differ in src/hone.js",
    });
  });

  it("fails naming a file only one build wrote", () => {
    const compared = comparePackedBuilds({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValueOnce({ outcome: "ok", value: "export {};\n" })
            .mockReturnValueOnce({
              outcome: "failed",
              error: { kind: "unreadable", path: "/second/src/extra.js", detail: "ENOENT" },
            }),
        },
        scratch: { digestOf: vi.fn<ScratchFilesPort["digestOf"]>() },
      },
      first: { built: { outputRoot: "/first", files: ["src/extra.js"] }, tarball: "/first.tgz" },
      second: { built: { outputRoot: "/second", files: [] }, tarball: "/second.tgz" },
    });

    expect(compared).toEqual({
      outcome: "failed",
      error: "FAIL: package determinism: two builds differ in src/extra.js",
    });
  });

  it("fails when identical builds pack into tarballs that differ", () => {
    const compared = comparePackedBuilds({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: "await run();\n" }),
        },
        scratch: {
          digestOf: vi
            .fn<ScratchFilesPort["digestOf"]>()
            .mockReturnValueOnce({ outcome: "ok", value: "first digest" })
            .mockReturnValueOnce({ outcome: "ok", value: "second digest" }),
        },
      },
      first: { built: { outputRoot: "/first", files: ["src/hone.js"] }, tarball: "/first.tgz" },
      second: { built: { outputRoot: "/second", files: ["src/hone.js"] }, tarball: "/second.tgz" },
    });

    expect(compared).toEqual({
      outcome: "failed",
      error: "FAIL: package determinism: the two builds' packed tarballs differ",
    });
  });

  it("fails when a tarball's digest cannot be read", () => {
    const compared = comparePackedBuilds({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: "await run();\n" }),
        },
        scratch: {
          digestOf: vi.fn<ScratchFilesPort["digestOf"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "effect-failed", detail: "ENOENT" },
          }),
        },
      },
      first: { built: { outputRoot: "/first", files: ["src/hone.js"] }, tarball: "/first.tgz" },
      second: { built: { outputRoot: "/second", files: ["src/hone.js"] }, tarball: "/second.tgz" },
    });

    expect(compared).toEqual({
      outcome: "failed",
      error: "FAIL: package determinism: the two builds' packed tarballs differ",
    });
  });
});
