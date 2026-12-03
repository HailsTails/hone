import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../application/ports/host/path-port.ts";
import { absoluteRootOf } from "../../domain/repository/absolute-root-of.ts";
import { createSettingsTextOf } from "./settings-text.ts";

describe("createSettingsTextOf", () => {
  it("reads and writes the settings file at the repository root", () => {
    const fileText: Pick<FileTextPort, "read" | "write"> = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "version": 2 }' }),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };
    const path: Pick<PathPort, "join"> = {
      join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/hone.config.json"),
    };
    const settingsTextOf = createSettingsTextOf({ fileText, path });
    const settingsText = settingsTextOf({ repoRoot: absoluteRootOf("/repo") });

    const read = settingsText.read({});
    const written = settingsText.write({ text: '{ "version": 2, "exclude": [] }' });

    expect([read, written]).toEqual([
      { outcome: "ok", value: '{ "version": 2 }' },
      { outcome: "ok", value: undefined },
    ]);
    expect(vi.mocked(path.join).mock.calls).toEqual([
      [{ segments: ["/repo", "hone.config.json"] }],
    ]);
    expect(vi.mocked(fileText.write).mock.calls).toEqual([
      [{ path: "/repo/hone.config.json", text: '{ "version": 2, "exclude": [] }' }],
    ]);
  });

  it("names an unreadable and an unwritable settings file as load failures", () => {
    const fileText: Pick<FileTextPort, "read" | "write"> = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/hone.config.json", detail: "ENOENT" },
      }),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "unwritable", path: "/repo/hone.config.json", detail: "EACCES" },
      }),
    };
    const path: Pick<PathPort, "join"> = {
      join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/hone.config.json"),
    };
    const settingsTextOf = createSettingsTextOf({ fileText, path });
    const settingsText = settingsTextOf({ repoRoot: absoluteRootOf("/repo") });

    const read = settingsText.read({});
    const written = settingsText.write({ text: "{}" });

    expect([read, written]).toEqual([
      {
        outcome: "failed",
        error: { kind: "file-unreadable", path: "/repo/hone.config.json", detail: "ENOENT" },
      },
      {
        outcome: "failed",
        error: { kind: "file-unwritable", path: "/repo/hone.config.json", detail: "EACCES" },
      },
    ]);
  });
});
