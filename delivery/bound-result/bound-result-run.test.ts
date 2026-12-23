import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import { defaultTypeScriptModules } from "../../src/infrastructure/engines/walker/runner/toolchain/typescript-parse.ts";
import { createParsePort } from "../../src/infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import { runBoundResultRecipe } from "./bound-result-run.ts";

const { default: syntaxApi } = await defaultTypeScriptModules.typescript();

const parsePort = createParsePort({ syntaxApi });

describe("runBoundResultRecipe", () => {
  it("prints its usage and exits 2 when given no file", () => {
    const process: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const files: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    runBoundResultRecipe({ process, files, parsePort });

    const calls = {
      errors: vi.mocked(process.writeError).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
      reads: vi.mocked(files.read).mock.calls,
    };

    expect(calls).toEqual({
      errors: [[{ text: "usage: bound-result <test file>...\n" }]],
      exits: [[{ code: 2 }]],
      reads: [],
    });
  });

  it("writes each file back bound and prints the sites left for a hand fix", () => {
    const process: ProcessPort = {
      arguments: ["a.test.ts"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const files: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "ok",
        value: `it("creates", () => {
  expect(createTotal(order)).toBe(5);
  expect(holds(order)).toBe(true);
});
`,
      }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };

    runBoundResultRecipe({ process, files, parsePort });

    const calls = {
      writes: vi.mocked(files.write).mock.calls,
      out: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(calls).toEqual({
      writes: [
        [
          {
            path: "a.test.ts",
            text: `it("creates", () => {
  const total = createTotal(order);

  expect(total).toBe(5);
  expect(holds(order)).toBe(true);
});
`,
          },
        ],
      ],
      out: [[{ text: "a.test.ts:3 unnamed\n" }]],
      exits: [[{ code: 0 }]],
    });
  });

  it("prints a file it cannot read and exits 1", () => {
    const process: ProcessPort = {
      arguments: ["gone.test.ts"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const files: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "gone.test.ts",
          detail: { kind: "parser-text", parser: "node", text: "no such file" },
        },
      }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    runBoundResultRecipe({ process, files, parsePort });

    const calls = {
      writes: vi.mocked(files.write).mock.calls,
      out: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(calls).toEqual({
      writes: [],
      out: [[{ text: "gone.test.ts no such file\n" }]],
      exits: [[{ code: 1 }]],
    });
  });

  it("prints a file it cannot write back and exits 1", () => {
    const process: ProcessPort = {
      arguments: ["locked.test.ts"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const files: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "" }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unwritable",
          path: "locked.test.ts",
          detail: { kind: "parser-text", parser: "node", text: "read-only" },
        },
      }),
    };

    runBoundResultRecipe({ process, files, parsePort });

    const calls = {
      out: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(calls).toEqual({
      out: [[{ text: "locked.test.ts read-only\n" }]],
      exits: [[{ code: 1 }]],
    });
  });

  it("goes on past a file it cannot read and prints every file's lines in order", () => {
    const process: ProcessPort = {
      arguments: ["gone.test.ts", "a.test.ts"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const files: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({
          outcome: "failed",
          error: {
            kind: "unreadable",
            path: "gone.test.ts",
            detail: { kind: "parser-text", parser: "node", text: "no such file" },
          },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: `it("checks", () => {
  expect(holds(order)).toBe(true);
});
`,
        }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };

    runBoundResultRecipe({ process, files, parsePort });

    const calls = {
      reads: vi.mocked(files.read).mock.calls,
      out: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(calls).toEqual({
      reads: [[{ path: "gone.test.ts" }], [{ path: "a.test.ts" }]],
      out: [[{ text: "gone.test.ts no such file\na.test.ts:2 unnamed\n" }]],
      exits: [[{ code: 1 }]],
    });
  });
});
