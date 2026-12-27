import type { UnmatchedFixture } from "../../../domain/repository/fixture-files.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";

const mapFoldersToHolderText = (folders: UnmatchedFixture["folders"]): string =>
  folders.every((folder) => folder === ".") ? "fixtures" : `fixtures of ${folders.join(" and ")}`;

export const mapUnmatchedFixtureToText = (request: UnmatchedFixture): string =>
  `${mapFoldersToHolderText(request.folders)} lists ${request.name}, which matches no folder this run checks`;

export const mapRemovedFixtureToLine = (request: { readonly fixture: UnmatchedFixture }): string =>
  `${SETTINGS_FILE_NAME} ${mapFoldersToHolderText(request.fixture.folders)} ${request.fixture.name} removed: stale, it matches no folder the run checks`;
