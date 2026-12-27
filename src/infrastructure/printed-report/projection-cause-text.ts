import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { NotIncludedCause, UnconfiguredCause } from "../../domain/runner/projection-cause.ts";
import { type FailureFieldsTable, mapFailureToText } from "./load-failures/failure-fields-table.ts";

type LeftOut = { readonly file: RepoPath };

type Unloaded = LeftOut & { readonly projectCommand: string };

type PlacedFile =
  | { readonly place: "root"; readonly name: string }
  | { readonly place: "folder"; readonly name: string; readonly folder: string };

const mapFileToPlace = (request: { readonly file: RepoPath }): PlacedFile => {
  const separator = request.file.lastIndexOf("/");
  return separator === -1
    ? { place: "root", name: request.file }
    : {
        place: "folder",
        name: request.file.slice(separator + 1),
        folder: request.file.slice(0, separator),
      };
};

const mapFileToFolderText = (request: LeftOut): string => {
  const placed = mapFileToPlace(request);
  return placed.place === "root" ? "the repository root" : placed.folder;
};

const ESLINT_OUT_OF_EFFECT = "the eslint configuration leaves the projection out of effect";

const mapFileToSpreadStep = (request: LeftOut): string =>
  `spread the default export of ${request.file}, or of a package's own ${request.file} in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration`;

const mapRecordedRuleToText = (
  request: LeftOut & {
    readonly recordedFile: RepoPath;
    readonly ruleId: string;
    readonly setting: string;
  },
): string =>
  `${ESLINT_OUT_OF_EFFECT}: ${request.recordedFile} has a record that turns ${request.ruleId} off, but the configuration leaves ${request.ruleId} ${request.setting} there; ${mapFileToSpreadStep(request)}`;

const mapFileToExtendStep = (request: LeftOut): string => {
  const placed = mapFileToPlace(request);
  const location = placed.place === "root" ? "for the files under check" : `in ${placed.folder}`;
  return `extend ./${placed.name} from the Oxlint configuration ${location}, after any configuration that changes the selected rules`;
};

const NOT_INCLUDED_FIELDS: FailureFieldsTable<NotIncludedCause, LeftOut> = {
  "eslint-file-outside-projection": ({ file }) => [
    `${ESLINT_OUT_OF_EFFECT} for a file under check; ${mapFileToSpreadStep({ file })}`,
  ],
  "eslint-rule-unconfigured": ({ failure, file }) => [
    `${ESLINT_OUT_OF_EFFECT}: no file under check has ${failure.ruleId} configured; ${mapFileToSpreadStep({ file })}`,
  ],
  "eslint-recorded-rule-on": ({ failure, file }) => [
    mapRecordedRuleToText({ ...failure, file, setting: "on" }),
  ],
  "eslint-recorded-rule-unconfigured": ({ failure, file }) => [
    mapRecordedRuleToText({ ...failure, file, setting: "unconfigured" }),
  ],
  "oxlint-projection-not-extended": ({ file }) => [mapFileToExtendStep({ file })],
  "oxlint-override-after-projection": ({ failure, file }) => [
    `an override loaded by ${failure.config} sets ${failure.rules.join(", ")} for ${failure.files.join(", ")} after the projection; ${mapFileToExtendStep({ file })}`,
  ],
};

const UNCONFIGURED_FIELDS: FailureFieldsTable<UnconfiguredCause, Unloaded> = {
  "eslint-config-absent": ({ file }) => [
    `${mapFileToFolderText({ file })} has no eslint configuration file on disk, so nothing loads that slice; run the tool that generates it (for sku, sku configure) before the check`,
  ],
  "oxlint-config-untracked": ({ file, projectCommand }) => [
    `${mapFileToFolderText({ file })} has no tracked Oxlint config; add and track one, or exclude files outside your intended scope and remove any obsolete projection; regenerate the projection with ${projectCommand}`,
  ],
};

export const mapNotIncludedCauseToText = (
  request: LeftOut & { readonly cause: NotIncludedCause },
): string =>
  mapFailureToText({
    table: NOT_INCLUDED_FIELDS,
    wording: { failure: request.cause, file: request.file },
  });

export const mapUnconfiguredCauseToText = (
  request: Unloaded & { readonly cause: UnconfiguredCause },
): string =>
  mapFailureToText({
    table: UNCONFIGURED_FIELDS,
    wording: {
      failure: request.cause,
      file: request.file,
      projectCommand: request.projectCommand,
    },
  });
