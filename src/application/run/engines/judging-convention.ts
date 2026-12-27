import { createRuleSetFacts } from "../../../domain/rule-set/rule-set-facts.ts";
import type { BoundCheckHit } from "../../../domain/runner/check-observations.ts";
import type { FolderCasing } from "../../../domain/settings/casing.ts";
import { findJudgingCasing } from "../../../domain/settings/judging-casing.ts";
import type { NamedEngineRun } from "../../ports/engine/engine-run.ts";

const mapHitToJudgedHit = (request: {
  readonly hit: BoundCheckHit;
  readonly casing: readonly FolderCasing[];
}): BoundCheckHit => {
  const { hit, casing } = request;
  if (createRuleSetFacts(hit).checks === "pieces") return hit;
  const judgedBy = findJudgingCasing({ check: hit.check, file: hit.file, casing });
  return judgedBy === undefined ? hit : { ...hit, judgedBy };
};

export const mapRunToJudgedRun = (request: {
  readonly run: NamedEngineRun;
  readonly casing: readonly FolderCasing[];
}): NamedEngineRun => ({
  ...request.run,
  hits: request.run.hits.map((hit) => mapHitToJudgedHit({ hit, casing: request.casing })),
});
