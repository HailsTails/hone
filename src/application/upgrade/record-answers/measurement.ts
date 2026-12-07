import {
  type ExceptionBaseline,
  UNMEASURED_EXCEPTION_BASELINE,
} from "../../../domain/records/discipline-exceptions/exception-baseline.ts";
import {
  legacyChainsIn,
  recordImportOf,
  type StructuralExceptionEntry,
} from "../../../domain/records/discipline-exceptions/exception-entry.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import { whyChainFormOf } from "../../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import type { PartialAssessment, Unmeasured } from "../../../domain/report/check-report.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createGitFailedAvailability } from "../../../domain/repository/git-failed-availability.ts";
import type { GitFailure } from "../../../domain/repository/git-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { TouchedSet } from "../../../domain/repository/touched-set.ts";
import type { Result } from "../../../domain/result.ts";
import type {
  Assessment,
  UnpinnedForfeitureAssessment,
} from "../../../domain/settings/assessment.ts";
import type { ExceptionEntryParser } from "../../ports/records/exception-entries.ts";
import type { FoundTreeExceptions } from "../../ports/records/exception-repository.ts";
import type { FoundTreeTextPort } from "../../ports/upgrade/found-tree-text.ts";
import { FOUND_TREE_REVISION } from "../found-tree/found-tree-reach.ts";

export type BaselineReach = {
  readonly repoRoot: AbsolutePath;
  readonly foundTree: FoundTreeTextPort;
  readonly exceptions: FoundTreeExceptions;
};

export type BaselineNeed =
  | { readonly kind: "settled"; readonly baseline: ExceptionBaseline }
  | { readonly kind: "read-at-base"; readonly sources: readonly RepoPath[] };

const FOUND_TREE_UNCHANGED: TouchedSet = { measured: "yes", paths: new Set() };

const forfeitureUnmeasured = (request: {
  readonly touched: TouchedSet;
  readonly records: readonly ExceptionRecord[];
}): readonly Unmeasured[] =>
  request.touched.measured === "no" &&
  request.records.some((record) => record.kind === "file-carve-out")
    ? [{ kind: "forfeiture-unmeasured", base: request.touched.base }]
    : [];

const fileCarveOutsIn = (request: { readonly records: readonly ExceptionRecord[] }): number =>
  request.records.filter((record) => record.kind === "file-carve-out").length;

export const createUpgradeTouchedSet = (request: {
  readonly assessment: Assessment<UnpinnedForfeitureAssessment>;
}): TouchedSet =>
  request.assessment.forfeiture === "elsewhere" ? { measured: "elsewhere" } : FOUND_TREE_UNCHANGED;

export const partialAssessmentsOf = (request: {
  readonly assessment: Assessment<UnpinnedForfeitureAssessment>;
  readonly records: readonly ExceptionRecord[];
}): readonly PartialAssessment[] =>
  request.assessment.forfeiture === "elsewhere"
    ? [{ concern: "forfeiture", assessedBy: "elsewhere", fileCarveOuts: fileCarveOutsIn(request) }]
    : [];

const importedRecords = (request: {
  readonly records: readonly ExceptionRecord[];
}): "present" | "absent" =>
  request.records.some((record) => recordImportOf({ record }).imported === "yes")
    ? "present"
    : "absent";

const legacyChainRecords = (request: {
  readonly records: readonly ExceptionRecord[];
}): "present" | "absent" =>
  request.records.some((record) => whyChainFormOf({ chain: record.whyChain }) === "legacy")
    ? "present"
    : "absent";

const legacyChainUnmeasured = (request: {
  readonly exceptionBaseline: ExceptionBaseline;
  readonly records: readonly ExceptionRecord[];
}): readonly Unmeasured[] =>
  request.exceptionBaseline.measured === "no" &&
  legacyChainRecords({ records: request.records }) === "present"
    ? [{ kind: "legacy-chain-unmeasured", base: request.exceptionBaseline.base }]
    : [];

const importUnmeasured = (request: {
  readonly exceptionBaseline: ExceptionBaseline;
  readonly records: readonly ExceptionRecord[];
}): readonly Unmeasured[] =>
  request.exceptionBaseline.measured === "no" &&
  importedRecords({ records: request.records }) === "present"
    ? [{ kind: "import-unmeasured", base: request.exceptionBaseline.base }]
    : [];

export const unmeasuredOf = (request: {
  readonly touched: TouchedSet;
  readonly exceptionBaseline: ExceptionBaseline;
  readonly records: readonly ExceptionRecord[];
}): readonly Unmeasured[] => [
  ...forfeitureUnmeasured(request),
  ...importUnmeasured(request),
  ...legacyChainUnmeasured(request),
];

const readFoundTreeTexts = (request: {
  readonly reach: BaselineReach;
  readonly files: readonly RepoPath[];
}): Result<ReadonlyMap<RepoPath, string>, GitFailure> => {
  const readings = request.files.map((file) => ({
    file,
    reading: request.reach.foundTree.readText({ repoRoot: request.reach.repoRoot, file }),
  }));
  const failed = readings.find(({ reading }) => reading.outcome === "failed");
  if (failed !== undefined && failed.reading.outcome === "failed") {
    return failed.reading;
  }
  return {
    outcome: "ok",
    value: new Map(
      readings.flatMap(({ file, reading }): readonly (readonly [RepoPath, string])[] =>
        reading.outcome === "ok" && reading.value.presence === "present-in-tree"
          ? [[file, reading.value.text]]
          : [],
      ),
    ),
  };
};

export type ImportedEntriesReader = Pick<
  ExceptionEntryParser,
  "importedEntriesIn" | "importSourcesOf"
>;

export const createBaselineNeed = (request: {
  readonly entries: readonly StructuralExceptionEntry[];
  readonly exceptionEntryParser: ImportedEntriesReader;
}): BaselineNeed => {
  const { entries, exceptionEntryParser } = request;
  if (
    exceptionEntryParser.importedEntriesIn({ entries }) === "absent" &&
    legacyChainsIn({ entries }) === "absent"
  ) {
    return { kind: "settled", baseline: UNMEASURED_EXCEPTION_BASELINE };
  }
  return { kind: "read-at-base", sources: exceptionEntryParser.importSourcesOf({ entries }) };
};

export const readBaselineAtBase = (request: {
  readonly reach: BaselineReach;
  readonly sources: readonly RepoPath[];
}): ExceptionBaseline => {
  const entriesAtBase = request.reach.exceptions.readAt();
  if (entriesAtBase.outcome === "failed") {
    return {
      measured: "no",
      base: createGitFailedAvailability({
        revision: FOUND_TREE_REVISION,
        failure: entriesAtBase.error,
      }),
    };
  }
  const texts = readFoundTreeTexts({ reach: request.reach, files: request.sources });
  if (texts.outcome === "failed") {
    return {
      measured: "no",
      base: createGitFailedAvailability({ revision: FOUND_TREE_REVISION, failure: texts.error }),
    };
  }
  return {
    measured: "yes",
    entriesAtBase: entriesAtBase.value,
    sourceTextsAtBase: texts.value,
    basePathOfRenamed: new Map(),
  };
};

export const createExceptionBaseline = (request: {
  readonly reach: BaselineReach;
  readonly exceptionEntryParser: ImportedEntriesReader;
  readonly entries: readonly StructuralExceptionEntry[];
}): ExceptionBaseline => {
  const need = createBaselineNeed(request);
  return need.kind === "settled"
    ? need.baseline
    : readBaselineAtBase({ reach: request.reach, sources: need.sources });
};
