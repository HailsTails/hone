import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../application/ports/host/path-port.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { createSettingsText } from "./settings-text.ts";

describe("createSettingsText", () => {
  it("reads and writes the settings file it is handed, under the repository root", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const fileText: Pick<FileTextPort, "read" | "write"> = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "version": 2 }' }),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };
    const path: Pick<PathPort, "join"> = {
      join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/config/hone.config.json"),
    };
    const settingsText = createSettingsText({
      fileText,
      path,
      repoRoot: repoRoot.value,
      settingsFile: settingsFile.value,
    });

    const read = settingsText.read();
    const written = settingsText.write({ text: '{ "version": 2, "exclude": [] }' });

    const joins = vi.mocked(path.join).mock.calls;
    const reads = vi.mocked(fileText.read).mock.calls;
    const writes = vi.mocked(fileText.write).mock.calls;

    expect({ read, written, joins, reads, writes }).toEqual({
      read: { outcome: "ok", value: '{ "version": 2 }' },
      written: { outcome: "ok", value: undefined },
      joins: [[{ segments: ["/repo", "config/hone.config.json"] }]],
      reads: [[{ path: "/repo/config/hone.config.json" }]],
      writes: [
        [{ path: "/repo/config/hone.config.json", text: '{ "version": 2, "exclude": [] }' }],
      ],
    });
  });

  it("names an unreadable and an unwritable settings file as load failures", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const fileText: Pick<FileTextPort, "read" | "write"> = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/repo/hone.config.json",
          detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
        },
      }),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unwritable",
          path: "/repo/hone.config.json",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      }),
    };
    const path: Pick<PathPort, "join"> = {
      join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/hone.config.json"),
    };
    const settingsText = createSettingsText({
      fileText,
      path,
      repoRoot: repoRoot.value,
      settingsFile: settingsFile.value,
    });

    const read = settingsText.read();
    const written = settingsText.write({ text: "{}" });

    expect([read, written]).toEqual([
      {
        outcome: "failed",
        error: {
          kind: "file-unreadable",
          path: "/repo/hone.config.json",
          detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
        },
      },
      {
        outcome: "failed",
        error: {
          kind: "file-unwritable",
          path: "/repo/hone.config.json",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
    ]);
  });
});
