import type { RuleContent } from "../../language-layer/rule-content.ts";
import {
  type Authorisation,
  mapSymptomToAuthorisation,
  type SymptomAddress,
} from "../../language-layer/symptom-catalogue.ts";
import type { Result } from "../../result.ts";
import type { RuleSetIdentity } from "../../rule-set/rule-set-identity-types.ts";
import { type OwnedName, ownedNameText } from "../../rule-set/rule-set-identity.ts";
import type { RecordReach, RecordRefusal, SymptomReach } from "./hone-record.ts";
import type { RecordedReach } from "./recorded-reach.ts";

export type FiledSymptom = {
  readonly symptom: SymptomAddress;
  readonly authorisation: Authorisation;
};

export const createFiledSymptom = (request: {
  readonly content: Pick<RuleContent<"correctUses">, "symptom">;
  readonly ruleSet: RuleSetIdentity;
  readonly name: string;
}): Result<FiledSymptom, readonly RecordRefusal[]> => {
  const symptom = { ruleSet: request.ruleSet, name: request.name };
  const held = request.content.symptom(symptom);
  return held.outcome === "failed"
    ? { outcome: "failed", error: [{ kind: "unknown-symptom", symptom: request.name }] }
    : {
        outcome: "ok",
        value: { symptom, authorisation: mapSymptomToAuthorisation({ symptom: held.value }) },
      };
};

export const mapRecordedToReach = (request: {
  readonly content: Pick<RuleContent, "check">;
  readonly symptom: SymptomAddress;
  readonly recorded: RecordedReach;
}): RecordReach => {
  const { recorded } = request;
  if (recorded.reaches === "whole-symptom") return { reaches: "whole-symptom" };
  const check = { name: recorded.check, symptom: request.symptom };
  return request.content.check(check).outcome === "failed"
    ? { reaches: "unknown-check", check: recorded.check }
    : { reaches: "one-check", check };
};

export const createDebtReach = (request: {
  readonly symptom: SymptomAddress;
  readonly reach: RecordReach;
}): Result<SymptomReach, readonly RecordRefusal[]> => {
  const { reach } = request;
  switch (reach.reaches) {
    case "whole-symptom":
    case "one-check":
      return { outcome: "ok", value: reach };
    case "unknown-check":
      return {
        outcome: "failed",
        error: [{ kind: "unknown-check", symptom: request.symptom.name, check: reach.check }],
      };
  }
};

export const createDeviationRecipe = (request: {
  readonly content: Pick<RuleContent, "recipe">;
  readonly ruleSet: RuleSetIdentity;
  readonly name: string;
  readonly recipeReason: string;
}): Result<OwnedName, readonly RecordRefusal[]> => {
  const found = request.content.recipe({ ruleSet: request.ruleSet, name: request.name });
  if (found.outcome === "failed") {
    return {
      outcome: "failed",
      error: [{ kind: "unknown-recipe", recipe: ownedNameText(request) }],
    };
  }
  const recipe = { ruleSet: found.value.ruleSet, name: found.value.name };
  const catalogueReason = found.value.reason.text;
  return catalogueReason === request.recipeReason
    ? { outcome: "ok", value: recipe }
    : {
        outcome: "failed",
        error: [
          {
            kind: "recipe-reason-not-the-catalogues",
            recipe,
            recipeReason: request.recipeReason,
            catalogueReason,
          },
        ],
      };
};
