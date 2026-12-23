import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { SettingsListEditor } from "../ports/settings/settings-list-editor.ts";
import type { SettingsText } from "../ports/settings/settings-text.ts";
import { removeSettingsListEntries } from "./remove-settings-list-entries.ts";

describe("removeSettingsListEntries", () => {
  it("writes the settings text with the entries removed and gives the entries back", () => {
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const settingsText: SettingsText = {
      read: vi
        .fn<SettingsText["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "exclude": ["dist"] }' }),
      write: vi.fn<SettingsText["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };
    const editor: SettingsListEditor = {
      remove: vi.fn<SettingsListEditor["remove"]>().mockReturnValue('{ "exclude": [] }'),
    };

    const removed = removeSettingsListEntries({
      settingsText,
      editor,
      removals: { exclude: [dist.value], fixtures: [] },
    });

    const removeCalls = vi.mocked(editor.remove).mock.calls;
    const writeCalls = vi.mocked(settingsText.write).mock.calls;

    expect(removed).toEqual({ outcome: "ok", value: { exclude: ["dist"], fixtures: [] } });
    expect(removeCalls).toEqual([
      [{ text: '{ "exclude": ["dist"] }', removals: { exclude: ["dist"], fixtures: [] } }],
    ]);
    expect(writeCalls).toEqual([[{ text: '{ "exclude": [] }' }]]);
  });

  it("writes the settings text when only fixtures entries are removed", () => {
    const settingsText: SettingsText = {
      read: vi
        .fn<SettingsText["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "fixtures": ["test-data"] }' }),
      write: vi.fn<SettingsText["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };
    const editor: SettingsListEditor = {
      remove: vi.fn<SettingsListEditor["remove"]>().mockReturnValue('{ "fixtures": [] }'),
    };

    const removed = removeSettingsListEntries({
      settingsText,
      editor,
      removals: { exclude: [], fixtures: ["test-data"] },
    });

    const writeCalls = vi.mocked(settingsText.write).mock.calls;

    expect(removed).toEqual({ outcome: "ok", value: { exclude: [], fixtures: ["test-data"] } });
    expect(writeCalls).toEqual([[{ text: '{ "fixtures": [] }' }]]);
  });

  it("neither reads nor writes the settings when there is nothing to remove", () => {
    const settingsText: SettingsText = {
      read: vi.fn<SettingsText["read"]>(),
      write: vi.fn<SettingsText["write"]>(),
    };
    const editor: SettingsListEditor = { remove: vi.fn<SettingsListEditor["remove"]>() };

    const removed = removeSettingsListEntries({
      settingsText,
      editor,
      removals: { exclude: [], fixtures: [] },
    });

    expect(removed).toEqual({ outcome: "ok", value: { exclude: [], fixtures: [] } });
    expect(settingsText.read).not.toHaveBeenCalled();
    expect(settingsText.write).not.toHaveBeenCalled();
  });

  it("gives the read failure and writes nothing when the settings cannot be read", () => {
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const settingsText: SettingsText = {
      read: vi.fn<SettingsText["read"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "file-unreadable",
          path: "/repo/hone.config.json",
          detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
        },
      }),
      write: vi.fn<SettingsText["write"]>(),
    };
    const editor: SettingsListEditor = { remove: vi.fn<SettingsListEditor["remove"]>() };

    const removed = removeSettingsListEntries({
      settingsText,
      editor,
      removals: { exclude: [dist.value], fixtures: [] },
    });

    expect(removed).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/repo/hone.config.json",
        detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
      },
    });
    expect(settingsText.write).not.toHaveBeenCalled();
  });

  it("gives the write failure when the settings cannot be written", () => {
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const settingsText: SettingsText = {
      read: vi
        .fn<SettingsText["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "exclude": ["dist"] }' }),
      write: vi.fn<SettingsText["write"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "file-unwritable",
          path: "/repo/hone.config.json",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      }),
    };
    const editor: SettingsListEditor = {
      remove: vi.fn<SettingsListEditor["remove"]>().mockReturnValue('{ "exclude": [] }'),
    };

    const removed = removeSettingsListEntries({
      settingsText,
      editor,
      removals: { exclude: [dist.value], fixtures: [] },
    });

    expect(removed).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unwritable",
        path: "/repo/hone.config.json",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });
  });
});
