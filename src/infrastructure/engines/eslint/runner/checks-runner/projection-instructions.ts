import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { ProjectionMiss, UnappliedSetting } from "../native-exceptions/projection-miss.ts";

const GENERATED_CONFIGURATION =
  "or, where a tool such as sku generates the configuration, last in the configuration the tool takes";

const BASE_PATH_NOTE =
  "; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration";

const UNAPPLIED_SETTING_TEXTS: Readonly<Record<UnappliedSetting, string>> = {
  on: "on",
  unconfigured: "unconfigured",
};

const mapProjectionMissToText = (request: {
  readonly judged: ProjectionMiss | undefined;
}): string => {
  const { judged } = request;
  switch (judged?.reason) {
    case undefined:
      return " for a file under check";
    case "rule-unconfigured":
      return `: no file under check has ${judged.ruleId} configured`;
    case "record-unapplied":
      return `: ${judged.file} has a record that turns ${judged.ruleId} off, but the configuration leaves ${judged.ruleId} ${UNAPPLIED_SETTING_TEXTS[judged.setting]} there`;
  }
};

export const createIncludeProjectionInstructions = (request: {
  readonly file: RepoPath;
  readonly judged: ProjectionMiss | undefined;
}): string =>
  `the eslint configuration leaves the projection out of effect${mapProjectionMissToText(request)}; spread the default export of ${request.file}, or of a package's own ${request.file} in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), ${GENERATED_CONFIGURATION}${BASE_PATH_NOTE}`;

export const createUnconfiguredSliceInstructions = (request: {
  readonly slice: RepoPath;
}): string =>
  `${request.slice.split("/").slice(0, -1).join("/")} has no eslint configuration file on disk, so nothing loads that slice; run the tool that generates it (for sku, sku configure) before the check`;
