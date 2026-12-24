import type { Result } from "../../domain/result.ts";
import type {
  SettingsListEditor,
  SettingsListRemovals,
} from "../ports/settings/settings-list-editor.ts";
import type { SettingsText, SettingsTextFailure } from "../ports/settings/settings-text.ts";

export type SettingsListEdit =
  | { readonly change: "none"; readonly removals: SettingsListRemovals }
  | { readonly change: "edited"; readonly removals: SettingsListRemovals; readonly text: string };

export const createSettingsListEdit = (request: {
  readonly settingsText: SettingsText;
  readonly editor: SettingsListEditor;
  readonly removals: SettingsListRemovals;
}): Result<SettingsListEdit, SettingsTextFailure> => {
  const { removals } = request;
  if (removals.exclude.length === 0 && removals.fixtures.length === 0) {
    return { outcome: "ok", value: { change: "none", removals } };
  }
  const text = request.settingsText.read();
  return text.outcome === "failed"
    ? text
    : {
        outcome: "ok",
        value: {
          change: "edited",
          removals,
          text: request.editor.remove({ text: text.value, removals }),
        },
      };
};

export const writeSettingsListEdit = (request: {
  readonly settingsText: SettingsText;
  readonly edit: SettingsListEdit;
}): Result<SettingsListRemovals, SettingsTextFailure> => {
  const { edit } = request;
  if (edit.change === "none") {
    return { outcome: "ok", value: edit.removals };
  }
  const written = request.settingsText.write({ text: edit.text });
  return written.outcome === "failed" ? written : { outcome: "ok", value: edit.removals };
};
