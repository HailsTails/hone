import { qualifiedAddressOf } from "../../../domain/language-layer/check-address.ts";
import { createRuleSetFacts } from "../../../domain/rule-set/rule-set-facts.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type {
  BoundCheckHit,
  JudgingConvention,
} from "../../../domain/runner/check-observations.ts";
import type { Conventions } from "../../../domain/settings/conventions.ts";
import { findJudgingCasing } from "../../../domain/settings/judging-casing.ts";
import {
  findJudgingTestFiles,
  mapCheckToTestFilesReading,
} from "../../../domain/settings/judging-test-files.ts";
import type { NamedEngineRun } from "../../ports/engine/engine-run.ts";

type JudgingConventions = Pick<Conventions, "casing" | "testFiles">;

type JudgedCheck = Pick<CheckBinding, "address" | "ruleSet" | "conventions" | "scope">;

const findJudgingConvention = (request: {
  readonly hit: BoundCheckHit;
  readonly conventions: JudgingConventions;
  readonly testFilesReaders: ReadonlySet<string>;
}): JudgingConvention | undefined => {
  const { hit, conventions } = request;
  const casing =
    createRuleSetFacts(hit).checks === "pieces"
      ? undefined
      : findJudgingCasing({ check: hit.check, file: hit.file, casing: conventions.casing });
  if (casing !== undefined) return casing;
  const reader = qualifiedAddressOf({ ruleSet: hit.ruleSet, address: hit.check });
  return request.testFilesReaders.has(reader)
    ? findJudgingTestFiles({ file: hit.file, testFiles: conventions.testFiles })
    : undefined;
};

export const mapRunToJudgedRun = (request: {
  readonly run: NamedEngineRun;
  readonly checks: readonly JudgedCheck[];
  readonly conventions: JudgingConventions;
}): NamedEngineRun => {
  const testFilesReaders = new Set(
    request.checks
      .filter((check) => mapCheckToTestFilesReading(check) === "read")
      .map(({ ruleSet, address }) => qualifiedAddressOf({ ruleSet, address })),
  );
  return {
    ...request.run,
    hits: request.run.hits.map((hit) => {
      const judgedBy = findJudgingConvention({
        hit,
        conventions: request.conventions,
        testFilesReaders,
      });
      return judgedBy === undefined ? hit : { ...hit, judgedBy };
    }),
  };
};
