import { qualifiedAddressOf } from "../../../domain/language-layer/check-address.ts";
import { createRuleSetFacts } from "../../../domain/rule-set/rule-set-facts.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type {
  BoundCheckHit,
  JudgingConvention,
} from "../../../domain/runner/check-observations.ts";
import type { Conventions } from "../../../domain/settings/conventions.ts";
import {
  createJudgingCasing,
  type FindJudgingCasing,
} from "../../../domain/settings/judging-casing.ts";
import {
  findJudgingTestFiles,
  mapCheckToTestFilesReading,
} from "../../../domain/settings/judging-test-files.ts";
import type { NamedEngineRun } from "../../ports/engine/engine-run.ts";

type JudgingConventions = Pick<Conventions, "casing" | "testFiles">;

type JudgedCheck = Pick<CheckBinding, "address" | "ruleSet" | "conventions" | "scope">;

const findJudgingConvention = (request: {
  readonly hit: BoundCheckHit;
  readonly testFiles: JudgingConventions["testFiles"];
  readonly findCasing: FindJudgingCasing;
  readonly testFilesReaders: ReadonlySet<string>;
}): JudgingConvention | undefined => {
  const { hit } = request;
  const casing =
    createRuleSetFacts(hit).checks === "pieces"
      ? undefined
      : request.findCasing({ check: hit.check, file: hit.file });
  if (casing !== undefined) return casing;
  const reader = qualifiedAddressOf({ ruleSet: hit.ruleSet, address: hit.check });
  return request.testFilesReaders.has(reader)
    ? findJudgingTestFiles({ file: hit.file, testFiles: request.testFiles })
    : undefined;
};

export const mapRunsToJudgedRuns = (request: {
  readonly runs: readonly NamedEngineRun[];
  readonly checks: readonly JudgedCheck[];
  readonly conventions: JudgingConventions;
}): readonly NamedEngineRun[] => {
  const { casing, testFiles } = request.conventions;
  const findCasing = createJudgingCasing({ casing });
  const testFilesReaders = new Set(
    request.checks
      .filter((check) => mapCheckToTestFilesReading(check) === "read")
      .map(({ ruleSet, address }) => qualifiedAddressOf({ ruleSet, address })),
  );
  return request.runs.map((run) => ({
    ...run,
    hits: run.hits.map((hit) => {
      const judgedBy = findJudgingConvention({
        hit,
        testFiles,
        findCasing,
        testFilesReaders,
      });
      return judgedBy === undefined ? hit : { ...hit, judgedBy };
    }),
  }));
};
