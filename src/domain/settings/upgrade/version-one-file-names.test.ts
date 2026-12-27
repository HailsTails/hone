import { expect, it } from "vitest";

import { SETTINGS_FILE_NAME } from "../settings-file.ts";
import {
  VERSION_ONE_EXCEPTIONS_FILE_NAME,
  VERSION_ONE_PROJECTION_FILE_NAME,
  VERSION_ONE_SETTINGS_FILE_NAME,
} from "./version-one-file-names.ts";

it.each([
  VERSION_ONE_SETTINGS_FILE_NAME,
  VERSION_ONE_PROJECTION_FILE_NAME,
  VERSION_ONE_EXCEPTIONS_FILE_NAME,
])("tells %s apart from the settings file a run reads", (name) => {
  expect(name).not.toBe(SETTINGS_FILE_NAME);
});
