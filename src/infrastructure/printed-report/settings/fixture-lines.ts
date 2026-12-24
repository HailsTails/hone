import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";

export const mapRemovedFixtureToLine = (request: { readonly fixture: string }): string =>
  `${SETTINGS_FILE_NAME} fixtures ${request.fixture} removed: stale, it matches no folder the run checks`;
