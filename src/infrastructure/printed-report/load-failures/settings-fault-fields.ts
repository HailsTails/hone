import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { SettingsFault } from "../../../domain/settings/settings-fault.ts";
import { mapFieldRefusedToFields } from "../field-refused-fields.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";

export const SETTINGS_FAULT_FIELDS: FailureFieldsTable<SettingsFault, { readonly whole: string }> =
  {
    "field-refused": ({ failure, whole }) => mapFieldRefusedToFields({ field: failure, whole }),
    "settings-unknown": ({ failure }) => [
      "not a settings key:",
      `${failure.settings.map((setting) => JSON.stringify(setting)).join(", ")};`,
      `${TOOL_IDENTITY.command} upgrade rewrites a settings file from an earlier version`,
    ],
    "layer-named-twice": ({ failure }) => [
      "layers:",
      failure.layer,
      "names more than one layer; a layer name is used once",
    ],
    "layer-folder-listed-twice": ({ failure }) => [
      "layers:",
      failure.folder,
      "is listed more than once; a folder belongs to one layer, once",
    ],
    "later-layer-reached": ({ failure }) => [
      "layers:",
      `${failure.layer} reaches ${failure.reached}, which is not listed before it;`,
      "a layer reaches only earlier layers",
    ],
    "layer-reached-twice": ({ failure }) => [
      "layers:",
      `${failure.layer} reaches ${failure.reached} more than once`,
    ],
    "casing-folder-listed-twice": ({ failure }) => [
      "casing:",
      failure.folder,
      "is listed more than once; a folder has one casing entry",
    ],
    "casing-unchosen": ({ failure }) => [
      "casing:",
      failure.folders.join(", "),
      "has an entry that chooses no casing; name one under files or identifiers",
    ],
    "test-files-folder-listed-twice": ({ failure }) => [
      "testFiles:",
      failure.folder,
      "is listed more than once; a folder has one testFiles entry",
    ],
    "suffix-in-two-roles": ({ failure }) => [
      "testFiles.integrationSuffixes:",
      failure.suffix,
      "is both a test suffix and an integration suffix; a name part holds one role",
    ],
    "fixtures-folder-listed-twice": ({ failure }) => [
      "fixtures:",
      failure.folder,
      "is listed more than once; a folder has one fixtures entry",
    ],
    "folder-in-two-roles": ({ failure }) => [
      "fixtures:",
      failure.folder,
      "is both a test folder and a fixture folder; a folder holds one role",
    ],
    "vendored-folder-listed-twice": ({ failure }) => [
      "vendored:",
      failure.folder,
      "is listed more than once; a folder has one vendored entry",
    ],
  };
