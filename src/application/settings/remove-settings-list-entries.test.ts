import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { SettingsListEditor } from "../ports/settings/settings-list-editor.ts";
import type { SettingsText } from "../ports/settings/settings-text.ts";
import { createSettingsListEdit, writeSettingsListEdit } from "./remove-settings-list-entries.ts";

describe("createSettingsListEdit", () => {
  it("builds the settings text with the entries removed and writes nothing", () => {
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const settingsText: SettingsText = {
      read: vi
        .fn<SettingsText["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "exclude": ["dist"] }' }),
      write: vi.fn<SettingsText["write"]>(),
    };
    const editor: SettingsListEditor = {
      remove: vi.fn<SettingsListEditor["remove"]>().mockReturnValue('{ "exclude": [] }'),
    };

    const edit = createSettingsListEdit({
      settingsText,
      editor,
      removals: { exclude: [dist.value], fixtures: [] },
    });

    const removeCalls = vi.mocked(editor.remove).mock.calls;

    expect(edit).toEqual({
      outcome: "ok",
      value: {
        change: "edited",
        removals: { exclude: ["dist"], fixtures: [] },
        text: '{ "exclude": [] }',
      },
    });
    expect(removeCalls).toEqual([
      [{ text: '{ "exclude": ["dist"] }', removals: { exclude: ["dist"], fixtures: [] } }],
    ]);
    expect(settingsText.write).not.toHaveBeenCalled();
  });

  it("builds the settings text when only fixtures entries are removed", () => {
    const settingsText: SettingsText = {
      read: vi
        .fn<SettingsText["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "fixtures": ["test-data"] }' }),
      write: vi.fn<SettingsText["write"]>(),
    };
    const editor: SettingsListEditor = {
      remove: vi.fn<SettingsListEditor["remove"]>().mockReturnValue('{ "fixtures": [] }'),
    };

    const edit = createSettingsListEdit({
      settingsText,
      editor,
      removals: { exclude: [], fixtures: [{ folders: ["."], name: "test-data" }] },
    });

    expect(edit).toEqual({
      outcome: "ok",
      value: {
        change: "edited",
        removals: { exclude: [], fixtures: [{ folders: ["."], name: "test-data" }] },
        text: '{ "fixtures": [] }',
      },
    });
  });

  it("reads nothing when there is nothing to remove", () => {
    const settingsText: SettingsText = {
      read: vi.fn<SettingsText["read"]>(),
      write: vi.fn<SettingsText["write"]>(),
    };
    const editor: SettingsListEditor = { remove: vi.fn<SettingsListEditor["remove"]>() };

    const edit = createSettingsListEdit({
      settingsText,
      editor,
      removals: { exclude: [], fixtures: [] },
    });

    expect(edit).toEqual({
      outcome: "ok",
      value: { change: "none", removals: { exclude: [], fixtures: [] } },
    });
    expect(settingsText.read).not.toHaveBeenCalled();
  });

  it("gives the read failure when the settings cannot be read", () => {
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const settingsText: SettingsText = {
      read: vi.fn<SettingsText["read"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "file-unreadable", path: "/repo/hone.config.json", detail: "ENOENT" },
      }),
      write: vi.fn<SettingsText["write"]>(),
    };
    const editor: SettingsListEditor = { remove: vi.fn<SettingsListEditor["remove"]>() };

    const edit = createSettingsListEdit({
      settingsText,
      editor,
      removals: { exclude: [dist.value], fixtures: [] },
    });

    expect(edit).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/repo/hone.config.json", detail: "ENOENT" },
    });
    expect(editor.remove).not.toHaveBeenCalled();
  });
});

describe("writeSettingsListEdit", () => {
  it("writes the edited settings text and gives the removed entries back", () => {
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const settingsText: SettingsText = {
      read: vi.fn<SettingsText["read"]>(),
      write: vi.fn<SettingsText["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };

    const written = writeSettingsListEdit({
      settingsText,
      edit: {
        change: "edited",
        removals: { exclude: [dist.value], fixtures: [] },
        text: '{ "exclude": [] }',
      },
    });

    const writeCalls = vi.mocked(settingsText.write).mock.calls;

    expect(written).toEqual({ outcome: "ok", value: { exclude: ["dist"], fixtures: [] } });
    expect(writeCalls).toEqual([[{ text: '{ "exclude": [] }' }]]);
  });

  it("writes nothing when the edit changes nothing", () => {
    const settingsText: SettingsText = {
      read: vi.fn<SettingsText["read"]>(),
      write: vi.fn<SettingsText["write"]>(),
    };

    const written = writeSettingsListEdit({
      settingsText,
      edit: { change: "none", removals: { exclude: [], fixtures: [] } },
    });

    expect(written).toEqual({ outcome: "ok", value: { exclude: [], fixtures: [] } });
    expect(settingsText.write).not.toHaveBeenCalled();
  });

  it("gives the write failure when the settings cannot be written", () => {
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const settingsText: SettingsText = {
      read: vi.fn<SettingsText["read"]>(),
      write: vi.fn<SettingsText["write"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "file-unwritable", path: "/repo/hone.config.json", detail: "EACCES" },
      }),
    };

    const written = writeSettingsListEdit({
      settingsText,
      edit: {
        change: "edited",
        removals: { exclude: [dist.value], fixtures: [] },
        text: '{ "exclude": [] }',
      },
    });

    expect(written).toEqual({
      outcome: "failed",
      error: { kind: "file-unwritable", path: "/repo/hone.config.json", detail: "EACCES" },
    });
  });
});
