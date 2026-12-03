import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import type { ExcludeEntriesEditor } from "../ports/settings/exclude-entries-editor.ts";
import type { SettingsText, SettingsTextFailure } from "../ports/settings/settings-text.ts";

export const removeExcludeEntries = (request: {
  readonly settingsText: SettingsText;
  readonly editor: ExcludeEntriesEditor;
  readonly entries: readonly RepoPath[];
}): Result<readonly RepoPath[], SettingsTextFailure> => {
  if (request.entries.length === 0) {
    return { outcome: "ok", value: [] };
  }
  const text = request.settingsText.read({});
  if (text.outcome === "failed") {
    return text;
  }
  const written = request.settingsText.write({
    text: request.editor.remove({ text: text.value, entries: request.entries }),
  });
  return written.outcome === "failed" ? written : { outcome: "ok", value: request.entries };
};
