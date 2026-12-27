import {
  type CheckAddressText,
  mapCheckToAddressText,
} from "../../language-layer/check-address-text.ts";
import {
  createHeldCheckContent,
  type HeldCheck,
  listOwnedChecks,
  mapChecksToHeldChecks,
  type RuleContent,
  type SymptomUnheld,
} from "../../language-layer/rule-content.ts";
import {
  createContentInEffect,
  type RuleSetCatalogue,
} from "../../language-layer/rule-sets-in-effect.ts";
import type {
  Check,
  CheckAddress,
  CheckContent,
  Symptom,
  SymptomAddress,
  SymptomCatalogue,
} from "../../language-layer/symptom-catalogue.ts";
import type { Result } from "../../result.ts";
import { TOOL_IDENTITY } from "../../rule-set/tool-identity.ts";
import type { ClauseAddress } from "../../rule-set/upgrade/clause-address-types.ts";
import {
  type ClauseIndex,
  createClauseIndex,
  createMemberClauseIndex,
  readClauseEntries,
  readClauseEntry,
} from "../../rule-set/upgrade/clause-address.ts";
import { mapRemedyToForm } from "../../runner/remedy-form.ts";
import type { Remedy } from "../../runner/runner-result-types.ts";
import type { ClauseChecks } from "./clause-checks.ts";
import type { Finding } from "./version-one-observation-types.ts";

export type VersionOneFormSight = { readonly form: string; readonly symptom: SymptomAddress };

export type VersionOneSight =
  | { readonly kind: "one-symptom"; readonly symptom: SymptomAddress }
  | { readonly kind: "symptom-by-form"; readonly forms: readonly VersionOneFormSight[] }
  | { readonly kind: "sees-no-symptom" };

export type VersionOneClause = {
  readonly clause: ClauseAddress;
  readonly sight: VersionOneSight;
  readonly checks: readonly CheckAddress[];
};

export type UpgradeCatalogue = RuleSetCatalogue & {
  readonly versionOneClauses: ClauseIndex<VersionOneClause>;
};

export type ToolUpgradeCatalogue = Omit<UpgradeCatalogue, "ruleSet">;

export type HeldVersionOneContent<Field extends keyof Symptom = keyof Symptom> = {
  readonly checks: readonly HeldCheck<Field>[];
  readonly clauseChecks: ClauseChecks<HeldCheck<Field>>;
};

export type VersionOneContent = {
  readonly toolCatalogue: SymptomCatalogue;
  readonly clauses: ClauseIndex<VersionOneClause>;
  readonly clauseChecks: ClauseChecks;
  readonly held: Result<HeldVersionOneContent, SymptomUnheld>;
};

const createClauseChecks = <Each extends CheckContent>(request: {
  readonly versionOneClauses: readonly ClauseIndex<VersionOneClause>[];
  readonly content: Pick<RuleContent<keyof Symptom, Each>, "check">;
}): ClauseChecks<Each> =>
  createClauseIndex({
    entries: request.versionOneClauses
      .flatMap((index) => readClauseEntries({ index }))
      .map(({ clause, checks }): readonly [ClauseAddress, readonly Each[]] => [
        clause,
        checks.flatMap((address) => {
          const check = request.content.check(address);
          return check.outcome === "ok" ? [check.value] : [];
        }),
      ]),
  });

export const createHeldVersionOneContent = (request: {
  readonly content: Pick<RuleContent<keyof Symptom, Check>, "symptom" | "catalogue">;
  readonly versionOneClauses: readonly ClauseIndex<VersionOneClause>[];
}): Result<HeldVersionOneContent, SymptomUnheld> => {
  const { content, versionOneClauses } = request;
  const held = mapChecksToHeldChecks({ content, checks: content.catalogue.checks });
  return held.outcome === "failed"
    ? held
    : {
        outcome: "ok",
        value: {
          checks: held.value,
          clauseChecks: createClauseChecks({
            versionOneClauses,
            content: createHeldCheckContent({ checks: held.value }),
          }),
        },
      };
};

export const createVersionOneContent = (request: {
  readonly tool: ToolUpgradeCatalogue;
  readonly teams: readonly UpgradeCatalogue[];
}): VersionOneContent => {
  const { tool, teams } = request;
  const content = createContentInEffect({ tool: tool.catalogue, teams });
  const versionOneClauses = [tool, ...teams].map((catalogue) => catalogue.versionOneClauses);
  return {
    toolCatalogue: tool.catalogue,
    clauses: createMemberClauseIndex({
      members: versionOneClauses.flatMap((index) => readClauseEntries({ index })),
    }),
    clauseChecks: createClauseChecks({ versionOneClauses, content }),
    held: createHeldVersionOneContent({ content, versionOneClauses }),
  };
};

export const listToolCheckAddresses = (request: {
  readonly tool: Pick<ToolUpgradeCatalogue, "catalogue">;
}): readonly CheckAddressText[] =>
  listOwnedChecks({
    catalogues: [{ ruleSet: TOOL_IDENTITY.ownRuleSet, catalogue: request.tool.catalogue }],
  }).map(({ check }) => mapCheckToAddressText({ check }));

export type SymptomReading =
  | { readonly reading: "named"; readonly symptom: SymptomAddress }
  | { readonly reading: "sees-no-symptom" }
  | { readonly reading: "not-in-catalogue" };

export type ClauseAndRemedy = Pick<Finding, "clause" | "remedy">;

const NOT_IN_CATALOGUE: SymptomReading = { reading: "not-in-catalogue" };

const mapFormsToSymptomReading = (request: {
  readonly forms: readonly VersionOneFormSight[];
  readonly remedy: Remedy | undefined;
}): SymptomReading => {
  const named = request.remedy === undefined ? undefined : mapRemedyToForm(request.remedy);
  const form = request.forms.find((candidate) => candidate.form === named);
  return form === undefined ? NOT_IN_CATALOGUE : { reading: "named", symptom: form.symptom };
};

const mapSightToSymptomReading = (request: {
  readonly sight: VersionOneSight;
  readonly remedy: Remedy | undefined;
}): SymptomReading => {
  switch (request.sight.kind) {
    case "one-symptom":
      return { reading: "named", symptom: request.sight.symptom };
    case "symptom-by-form":
      return mapFormsToSymptomReading({ forms: request.sight.forms, remedy: request.remedy });
    case "sees-no-symptom":
      return { reading: "sees-no-symptom" };
  }
};

export const mapFindingToSymptomReading = (request: {
  readonly clauses: ClauseIndex<VersionOneClause>;
  readonly finding: ClauseAndRemedy;
}): SymptomReading => {
  const listed = readClauseEntry({ index: request.clauses, clause: request.finding.clause });
  return listed === undefined
    ? NOT_IN_CATALOGUE
    : mapSightToSymptomReading({ sight: listed.sight, remedy: request.finding.remedy });
};
