import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { createPackedBuildsComparison } from "./packed-builds-comparison.ts";

describe("createPackedBuildsComparison", () => {
  it("passes when every built file and the packed tarballs are identical", () => {
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "await run();\n" });
    const digestOf = vi
      .fn<ScratchFilesPort["digestOf"]>()
      .mockReturnValue({ outcome: "ok", value: "digest" });

    const comparison = createPackedBuildsComparison({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      fileText: { read },
      scratch: { digestOf },
    });

    const compared = comparison.run({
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
    const comparison = createPackedBuildsComparison({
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
    });

    const compared = comparison.run({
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
      error: { kind: "builds-differ", files: ["src/hone.js"] },
    });
  });

  it("fails naming, in order, each file only one build wrote, from either build, reading none", () => {
    const read = vi.fn<FileTextPort["read"]>();
    const comparison = createPackedBuildsComparison({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      fileText: { read },
      scratch: { digestOf: vi.fn<ScratchFilesPort["digestOf"]>() },
    });

    const compared = comparison.run({
      first: { built: { outputRoot: "/first", files: ["src/b.js"] }, tarball: "/first.tgz" },
      second: { built: { outputRoot: "/second", files: ["src/a.js"] }, tarball: "/second.tgz" },
    });

    expect({ compared, read: read.mock.calls }).toEqual({
      compared: {
        outcome: "failed",
        error: { kind: "builds-differ", files: ["src/a.js", "src/b.js"] },
      },
      read: [],
    });
  });

  it.each([
    {
      side: "first",
      first: {
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/first/src/hone.js",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
      second: { outcome: "ok", value: "export {};\n" },
      unread: {
        kind: "unreadable",
        path: "/first/src/hone.js",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    },
    {
      side: "second",
      first: { outcome: "ok", value: "export {};\n" },
      second: {
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/second/src/hone.js",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
      unread: {
        kind: "unreadable",
        path: "/second/src/hone.js",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    },
  ] as const)(
    "fails naming a built file the $side build's read cannot read, with the read's detail",
    ({ first, second, unread }) => {
      const comparison = createPackedBuildsComparison({
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValueOnce(first)
            .mockReturnValueOnce(second),
        },
        scratch: { digestOf: vi.fn<ScratchFilesPort["digestOf"]>() },
      });

      const compared = comparison.run({
        first: { built: { outputRoot: "/first", files: ["src/hone.js"] }, tarball: "/first.tgz" },
        second: {
          built: { outputRoot: "/second", files: ["src/hone.js"] },
          tarball: "/second.tgz",
        },
      });

      expect(compared).toEqual({
        outcome: "failed",
        error: { kind: "built-file-unread", failure: unread },
      });
    },
  );

  it("fails when identical builds pack into tarballs that differ", () => {
    const comparison = createPackedBuildsComparison({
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
    });

    const compared = comparison.run({
      first: { built: { outputRoot: "/first", files: ["src/hone.js"] }, tarball: "/first.tgz" },
      second: { built: { outputRoot: "/second", files: ["src/hone.js"] }, tarball: "/second.tgz" },
    });

    expect(compared).toEqual({
      outcome: "failed",
      error: { kind: "tarballs-differ" },
    });
  });

  it.each([
    {
      side: "first",
      first: { outcome: "failed", error: { kind: "parser-text", parser: "node", text: "ENOENT" } },
      second: { outcome: "ok", value: "digest" },
      error: {
        kind: "tarball-digest-unread",
        path: "/first.tgz",
        detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
      },
    },
    {
      side: "second",
      first: { outcome: "ok", value: "digest" },
      second: { outcome: "failed", error: { kind: "parser-text", parser: "node", text: "EACCES" } },
      error: {
        kind: "tarball-digest-unread",
        path: "/second.tgz",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    },
  ] as const)(
    "fails naming the $side tarball when its digest cannot be read, with the digest's detail",
    ({ first, second, error }) => {
      const comparison = createPackedBuildsComparison({
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: "await run();\n" }),
        },
        scratch: {
          digestOf: vi
            .fn<ScratchFilesPort["digestOf"]>()
            .mockReturnValueOnce(first)
            .mockReturnValueOnce(second),
        },
      });

      const compared = comparison.run({
        first: { built: { outputRoot: "/first", files: ["src/hone.js"] }, tarball: "/first.tgz" },
        second: {
          built: { outputRoot: "/second", files: ["src/hone.js"] },
          tarball: "/second.tgz",
        },
      });

      expect(compared).toEqual({ outcome: "failed", error });
    },
  );
});
