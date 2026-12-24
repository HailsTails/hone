import type { Result } from "../../domain/result.ts";
import type {
  SettingsListEditor,
  SettingsListRemovals,
} from "../ports/settings/settings-list-editor.ts";
import type { SettingsText, SettingsTextFailure } from "../ports/settings/settings-text.ts";

export const removeSettingsListEntries = (request: {
  readonly settingsText: SettingsText;
  readonly editor: SettingsListEditor;
  readonly removals: SettingsListRemovals;
}): Result<SettingsListRemovals, SettingsTextFailure> => {
  const { removals } = request;
  if (removals.exclude.length === 0 && removals.fixtures.length === 0) {
    return { outcome: "ok", value: removals };
  }
  const text = request.settingsText.read();
  if (text.outcome === "failed") {
    return text;
  }
  const written = request.settingsText.write({
    text: request.editor.remove({ text: text.value, removals }),
  });
  return written.outcome === "failed" ? written : { outcome: "ok", value: removals };
};
