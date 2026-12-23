import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readItemMoves } from "./item-moves.ts";

const ROOT = "/ws";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => ROOT });

describe("readItemMoves", () => {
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

    const moves = readItemMoves({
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
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value:
          '# Does one job\n\n```json\n{ "standing": "accepted" }\n```\n\nWhy a unit holds one job.\n',
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "ok",
      value: [
        {
          path: "/ws/rules/cases/does-one-job.json",
          folder: "/ws/rules/cases",
          text: '{ "standing": "accepted" }\n',
        },
        {
          path: "/ws/rules/cases/does-one-job.md",
          folder: "/ws/rules/cases",
          text: "# Does one job\n\nWhy a unit holds one job.\n",
        },
      ],
    });
  });

  it("moves nothing for an item that already has its facts file beside its page", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "a.json", kind: "file" },
            { name: "a.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({ outcome: "ok", value: "# A\n" }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({ outcome: "ok", value: [] });
  });

  it("takes the facts off a page when an earlier upgrade stopped after writing them beside it", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "a.json", kind: "file" },
            { name: "a.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: '# A\n\n```json\n{ "serves": [] }\n```\n' })
        .mockReturnValueOnce({ outcome: "ok", value: '{ "serves": [] }\n' }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "ok",
      value: [
        {
          path: "/ws/rules/cases/a.json",
          folder: "/ws/rules/cases",
          text: '{ "serves": [] }\n',
        },
        { path: "/ws/rules/cases/a.md", folder: "/ws/rules/cases", text: "# A\n" },
      ],
    });
  });

  it("leaves a page alone when its json block says other than the facts beside it", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "a.json", kind: "file" },
            { name: "a.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: '# A\n\n```json\n{ "serves": [] }\n```\n' })
        .mockReturnValueOnce({ outcome: "ok", value: "{}\n" }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({ outcome: "ok", value: [] });
  });

  it("keeps the line ends of the page and of the facts a recipe came with", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "typescript", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "recipes", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "seam.json", kind: "file" },
            { name: "seam.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: "# Seam\r\n\r\n## Examples\r\n\r\n### An else\r\n\r\nReturn first.\r\n",
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value:
            '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }\n',
        }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "ok",
      value: [
        {
          path: "/ws/rules/typescript/recipes/seam/an-else.md",
          folder: "/ws/rules/typescript/recipes/seam",
          text: "# An else\r\n\r\nReturn first.\r\n",
        },
        {
          path: "/ws/rules/typescript/recipes/seam/an-else.json",
          folder: "/ws/rules/typescript/recipes/seam",
          text: '{\n  "answers": [\n    {\n      "check": "a#b",\n      "form": "c"\n    }\n  ]\n}\n',
        },
        {
          path: "/ws/rules/typescript/recipes/seam.md",
          folder: "/ws/rules/typescript/recipes",
          text: "# Seam\r\n",
        },
        {
          path: "/ws/rules/typescript/recipes/seam.json",
          folder: "/ws/rules/typescript/recipes",
          text: "{}\n",
        },
      ],
    });
  });

  it("ends both files like the page when the page held the facts", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "a.md", kind: "file" }] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: "# A\r\n\r\n```json\r\n{\r\n}\r\n```\r\n" }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "ok",
      value: [
        { path: "/ws/rules/cases/a.json", folder: "/ws/rules/cases", text: "{\r\n}\r\n" },
        { path: "/ws/rules/cases/a.md", folder: "/ws/rules/cases", text: "# A\r\n" },
      ],
    });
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

    const moves = readItemMoves({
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

    const moves = readItemMoves({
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
        detail: {
          kind: "item",
          fault: { kind: "text-above-facts" },
        },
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

    const moves = readItemMoves({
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
        detail: {
          kind: "item",
          fault: { kind: "page-missing", page: "does-one-job.md" },
        },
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
          detail: { kind: "parser-text", parser: "node", text: "permission denied" },
        },
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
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
        detail: { kind: "parser-text", parser: "node", text: "permission denied" },
      },
    });
  });

  it("fails as unreadable naming a folder whose joined path is not absolute, listing nothing", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const path: PathPort = {
      ...PATH,
      join: vi.fn<PathPort["join"]>().mockReturnValueOnce("ws/rules"),
    };
    const directory: DirectoryPort = {
      list: vi.fn<DirectoryPort["list"]>(),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({ fileText, directory, path, ruleSetRoot: ruleSetRoot.value });

    expect(moves).toStrictEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "ws/rules", detail: { kind: "path-not-absolute" } },
    });
    expect(directory.list).not.toHaveBeenCalled();
  });

  it("fails as unreadable with Node's words naming a folder it cannot list", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const rulesFolder = createAbsoluteRoot("/ws/rules");
    assert(rulesFolder.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "directory-unreadable",
          path: rulesFolder.value,
          detail: { kind: "parser-text", parser: "node", text: "permission denied" },
        },
      }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/ws/rules",
        detail: { kind: "parser-text", parser: "node", text: "permission denied" },
      },
    });
  });

  it("moves each example of a recipe whose facts and page hold them into files of its own", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "typescript", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "recipes", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "guard-clauses.json", kind: "file" },
            { name: "guard-clauses.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: "# Guard clauses\n\n## Examples\n\n### An else\n\nReturn first.\n",
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value:
            '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
        }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "ok",
      value: [
        {
          path: "/ws/rules/typescript/recipes/guard-clauses/an-else.md",
          folder: "/ws/rules/typescript/recipes/guard-clauses",
          text: "# An else\n\nReturn first.\n",
        },
        {
          path: "/ws/rules/typescript/recipes/guard-clauses/an-else.json",
          folder: "/ws/rules/typescript/recipes/guard-clauses",
          text: '{\n  "answers": [\n    {\n      "check": "a#b",\n      "form": "c"\n    }\n  ]\n}\n',
        },
        {
          path: "/ws/rules/typescript/recipes/guard-clauses.md",
          folder: "/ws/rules/typescript/recipes",
          text: "# Guard clauses\n",
        },
        {
          path: "/ws/rules/typescript/recipes/guard-clauses.json",
          folder: "/ws/rules/typescript/recipes",
          text: "{}\n",
        },
      ],
    });
  });

  it("moves the examples of a recipe that holds its facts in its page in the same run, writing each file once", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "typescript", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "recipes", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [{ name: "guard-clauses.md", kind: "file" }],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value:
          '# Guard clauses\n\n```json\n{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }\n```\n\n## Examples\n\n### An else\n',
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "ok",
      value: [
        {
          path: "/ws/rules/typescript/recipes/guard-clauses/an-else.md",
          folder: "/ws/rules/typescript/recipes/guard-clauses",
          text: "# An else\n",
        },
        {
          path: "/ws/rules/typescript/recipes/guard-clauses/an-else.json",
          folder: "/ws/rules/typescript/recipes/guard-clauses",
          text: '{\n  "answers": [\n    {\n      "check": "a#b",\n      "form": "c"\n    }\n  ]\n}\n',
        },
        {
          path: "/ws/rules/typescript/recipes/guard-clauses.json",
          folder: "/ws/rules/typescript/recipes",
          text: "{}\n",
        },
        {
          path: "/ws/rules/typescript/recipes/guard-clauses.md",
          folder: "/ws/rules/typescript/recipes",
          text: "# Guard clauses\n",
        },
      ],
    });
  });

  it("moves the facts alone of a recipe that holds them in its page and names no example", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "typescript", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "recipes", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [{ name: "guard-clauses.md", kind: "file" }],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: "# Guard clauses\n\n```json\n{}\n```\n" }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "ok",
      value: [
        {
          path: "/ws/rules/typescript/recipes/guard-clauses.json",
          folder: "/ws/rules/typescript/recipes",
          text: "{}\n",
        },
        {
          path: "/ws/rules/typescript/recipes/guard-clauses.md",
          folder: "/ws/rules/typescript/recipes",
          text: "# Guard clauses\n",
        },
      ],
    });
  });

  it("fails as malformed naming the facts of a recipe whose example already has files of its own that say other", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "typescript", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "recipes", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "guard-clauses", kind: "directory" },
            { name: "guard-clauses.json", kind: "file" },
            { name: "guard-clauses.md", kind: "file" },
          ],
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "an-else.json", kind: "file" },
            { name: "an-else.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: "# Guard clauses\n" })
        .mockReturnValueOnce({ outcome: "ok", value: "{}\n" })
        .mockReturnValueOnce({ outcome: "ok", value: "# An else\n" })
        .mockReturnValueOnce({
          outcome: "ok",
          value:
            '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
        }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/ws/rules/typescript/recipes/guard-clauses.json",
        detail: {
          kind: "item",
          fault: {
            kind: "example-page-differs",
            example: "an-else",
            page: "typescript/recipes/guard-clauses/an-else.md",
          },
        },
      },
    });
  });

  it("fails as unreadable naming a recipe's facts file it cannot read", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "typescript", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "recipes", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "guard-clauses.json", kind: "file" },
            { name: "guard-clauses.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: "# Guard clauses\n" })
        .mockReturnValueOnce({
          outcome: "failed",
          error: {
            kind: "unreadable",
            path: "/ws/a.json",
            detail: { kind: "parser-text", parser: "node", text: "permission denied" },
          },
        }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/ws/rules/typescript/recipes/guard-clauses.json",
        detail: { kind: "parser-text", parser: "node", text: "permission denied" },
      },
    });
  });

  it("moves nothing for a recipe with its facts beside its page and no example", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "typescript", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "recipes", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "guard-clauses.json", kind: "file" },
            { name: "guard-clauses.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: "# Guard clauses\n" })
        .mockReturnValueOnce({ outcome: "ok", value: "{}" }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({ outcome: "ok", value: [] });
  });

  it("moves the facts of an item that is no recipe whole, leaving a key it doesn't take to the check", () => {
    const ruleSetRoot = createAbsoluteRoot("/ws");
    assert(ruleSetRoot.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "a.md", kind: "file" }] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: '# A\n\n```json\n{ "examples": 1 }\n```\n' }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const moves = readItemMoves({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(moves).toStrictEqual({
      outcome: "ok",
      value: [
        {
          path: "/ws/rules/cases/a.json",
          folder: "/ws/rules/cases",
          text: '{ "examples": 1 }\n',
        },
        { path: "/ws/rules/cases/a.md", folder: "/ws/rules/cases", text: "# A\n" },
      ],
    });
  });
});
