import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import { mapLaunchEntriesToCount, writeOxlintLaunch } from "./oxlint-launch.ts";

describe("writeOxlintLaunch", () => {
  it.each([
    {
      script: "/work/install/node_modules/oxlint/bin/oxlint",
      written: [[{ path: "/t/oxlint-launches/4242", text: "" }]],
    },
    {
      script: "C:\\work\\node_modules\\oxlint\\bin\\oxlint",
      written: [[{ path: "/t/oxlint-launches/4242", text: "" }]],
    },
    { script: "/work/install/node_modules/@hailstails/hone/dist/hone.js", written: [] },
    { script: "/work/install/node_modules/oxlint/bin/oxlint-lsp", written: [] },
    { script: undefined, written: [] },
  ])(
    "records a launch, named by its process, only for Oxlint's own command: $script",
    ({ script, written }) => {
      const write = vi
        .fn<FileTextPort["write"]>()
        .mockReturnValue({ outcome: "ok", value: undefined });
      const join = vi.fn<PathPort["join"]>().mockReturnValue("/t/oxlint-launches/4242");

      writeOxlintLaunch({
        script,
        processId: 4242,
        launchesFolder: "/t/oxlint-launches",
        fileText: { write },
        path: { join },
        process: { writeError: vi.fn<ProcessPort["writeError"]>() },
      });

      expect(write.mock.calls).toEqual(written);
    },
  );

  it("names the launch file from the folder and the process id", () => {
    const join = vi.fn<PathPort["join"]>().mockReturnValue("/t/oxlint-launches/4242");

    writeOxlintLaunch({
      script: "/work/install/node_modules/oxlint/bin/oxlint",
      processId: 4242,
      launchesFolder: "/t/oxlint-launches",
      fileText: {
        write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
      },
      path: { join },
      process: { writeError: vi.fn<ProcessPort["writeError"]>() },
    });

    expect(join.mock.calls).toEqual([[{ segments: ["/t/oxlint-launches", "4242"] }]]);
  });

  it("records nothing when no launches folder is named", () => {
    const write = vi.fn<FileTextPort["write"]>();

    writeOxlintLaunch({
      script: "/work/install/node_modules/oxlint/bin/oxlint",
      processId: 4242,
      launchesFolder: undefined,
      fileText: { write },
      path: { join: vi.fn<PathPort["join"]>() },
      process: { writeError: vi.fn<ProcessPort["writeError"]>() },
    });

    expect(write).not.toHaveBeenCalled();
  });

  it("says on standard error when a launch could not be recorded", () => {
    const writeError = vi.fn<ProcessPort["writeError"]>();

    writeOxlintLaunch({
      script: "/work/install/node_modules/oxlint/bin/oxlint",
      processId: 4242,
      launchesFolder: "/t/oxlint-launches",
      fileText: {
        write: vi.fn<FileTextPort["write"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "unwritable",
            path: "/t/oxlint-launches/4242",
            detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
          },
        }),
      },
      path: { join: vi.fn<PathPort["join"]>().mockReturnValue("/t/oxlint-launches/4242") },
      process: { writeError },
    });

    expect(writeError.mock.calls).toEqual([
      [{ text: "speed-baseline: Oxlint launch unrecorded at /t/oxlint-launches/4242: ENOSPC\n" }],
    ]);
  });
});

describe("mapLaunchEntriesToCount", () => {
  it("counts one launch per file, leaving folders out", () => {
    const entries = [
      { name: "4242", kind: "file" },
      { name: "4243", kind: "file" },
      { name: "nested", kind: "directory" },
    ] as const;

    const count = mapLaunchEntriesToCount({ entries });

    expect(count).toBe(2);
  });
});
