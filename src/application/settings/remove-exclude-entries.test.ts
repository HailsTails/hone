import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { ExcludeEntriesEditor } from "../ports/settings/exclude-entries-editor.ts";
import type { SettingsText } from "../ports/settings/settings-text.ts";
import { removeExcludeEntries } from "./remove-exclude-entries.ts";

describe("removeExcludeEntries", () => {
  it("writes the settings text with the entries removed and gives the entries back", () => {
    const distFolder = createRepoPath("dist");
    assert(distFolder.outcome === "ok");

    const settingsText: SettingsText = {
      read: vi
        .fn<SettingsText["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "exclude": ["dist"] }' }),
      write: vi.fn<SettingsText["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };
    const editor: ExcludeEntriesEditor = {
      remove: vi.fn<ExcludeEntriesEditor["remove"]>().mockReturnValue('{ "exclude": [] }'),
    };

    const removed = removeExcludeEntries({ settingsText, editor, entries: [distFolder.value] });

    expect(removed).toEqual({ outcome: "ok", value: [distFolder.value] });
    expect(vi.mocked(editor.remove).mock.calls).toEqual([
      [{ text: '{ "exclude": ["dist"] }', entries: [distFolder.value] }],
    ]);
    expect(vi.mocked(settingsText.write).mock.calls).toEqual([[{ text: '{ "exclude": [] }' }]]);
  });

  it("neither reads nor writes the settings when there is nothing to remove", () => {
    const settingsText: SettingsText = {
      read: vi.fn<SettingsText["read"]>(),
      write: vi.fn<SettingsText["write"]>(),
    };
    const editor: ExcludeEntriesEditor = { remove: vi.fn<ExcludeEntriesEditor["remove"]>() };

    const removed = removeExcludeEntries({ settingsText, editor, entries: [] });

    expect(removed).toEqual({ outcome: "ok", value: [] });
    expect(settingsText.read).not.toHaveBeenCalled();
    expect(settingsText.write).not.toHaveBeenCalled();
  });

  it("gives the read failure and writes nothing when the settings cannot be read", () => {
    const distFolder = createRepoPath("dist");
    assert(distFolder.outcome === "ok");

    const settingsText: SettingsText = {
      read: vi.fn<SettingsText["read"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "file-unreadable", path: "/repo/hone.config.json", detail: "ENOENT" },
      }),
      write: vi.fn<SettingsText["write"]>(),
    };
    const editor: ExcludeEntriesEditor = { remove: vi.fn<ExcludeEntriesEditor["remove"]>() };

    const removed = removeExcludeEntries({ settingsText, editor, entries: [distFolder.value] });

    expect(removed).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/repo/hone.config.json", detail: "ENOENT" },
    });
    expect(settingsText.write).not.toHaveBeenCalled();
  });

  it("gives the write failure when the settings cannot be written", () => {
    const distFolder = createRepoPath("dist");
    assert(distFolder.outcome === "ok");

    const settingsText: SettingsText = {
      read: vi
        .fn<SettingsText["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "exclude": ["dist"] }' }),
      write: vi.fn<SettingsText["write"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "file-unwritable", path: "/repo/hone.config.json", detail: "EACCES" },
      }),
    };
    const editor: ExcludeEntriesEditor = {
      remove: vi.fn<ExcludeEntriesEditor["remove"]>().mockReturnValue('{ "exclude": [] }'),
    };

    const removed = removeExcludeEntries({ settingsText, editor, entries: [distFolder.value] });

    expect(removed).toEqual({
      outcome: "failed",
      error: { kind: "file-unwritable", path: "/repo/hone.config.json", detail: "EACCES" },
    });
  });
});
