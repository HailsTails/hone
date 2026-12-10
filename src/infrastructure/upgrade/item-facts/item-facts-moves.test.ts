import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readItemFactsMoves } from "./item-facts-moves.ts";

const ROOT = "/ws";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => ROOT });

const FACTS_PAGE =
  '# Does one job\n\n```json\n{ "standing": "accepted" }\n```\n\nWhy a unit holds one job.\n';

describe("readItemFactsMoves", () => {
  it("moves nothing when the rule set has no rules folder", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi.fn<DirectoryPort["list"]>(),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("absent"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemFactsMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({ outcome: "ok", value: [] });
    expect(directory.list).not.toHaveBeenCalled();
  });

  it("moves the page and its facts of an item that holds facts in its page", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [{ name: "does-one-job.md", kind: "file" }],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({ outcome: "ok", value: FACTS_PAGE }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemFactsMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "ok",
      value: [
        {
          path: "/ws/rules/cases/does-one-job.md",
          text: "# Does one job\n\nWhy a unit holds one job.\n",
        },
        { path: "/ws/rules/cases/does-one-job.json", text: '{ "standing": "accepted" }\n' },
      ],
    });
  });

  it("does not read an item that already has its facts file beside it", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "does-one-job.json", kind: "file" },
            { name: "does-one-job.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemFactsMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({ outcome: "ok", value: [] });
    expect(fileText.read).not.toHaveBeenCalled();
  });

  it("moves nothing for a page that holds no facts block", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [{ name: "does-one-job.md", kind: "file" }],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: "# Does one job\n\nProse only.\n" }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemFactsMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({ outcome: "ok", value: [] });
  });

  it("fails as malformed naming a page with prose above its facts block", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [{ name: "does-one-job.md", kind: "file" }],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value: "# Does one job\n\nProse above.\n\n```json\n{}\n```\n",
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemFactsMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/ws/rules/cases/does-one-job.md",
        detail: "holds more than its title line above its json block of facts",
      },
    });
  });

  it("fails as malformed naming a facts file with no page beside it", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [{ name: "does-one-job.json", kind: "file" }],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemFactsMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/ws/rules/cases/does-one-job.json",
        detail: "has no does-one-job.md beside it to hold its title and prose",
      },
    });
  });

  it("fails as unreadable naming a page it cannot read", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [{ name: "does-one-job.md", kind: "file" }],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/ws/rules/cases/does-one-job.md",
          detail: "permission denied",
        },
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemFactsMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/ws/rules/cases/does-one-job.md",
        detail: "permission denied",
      },
    });
  });
});
