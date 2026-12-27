import type { CatalogueReadFailure } from "../../domain/language-layer/catalogue-failure.ts";
import {
  createRuleSetsInEffect,
  createToolRuleSetInEffect,
  type RuleSetCatalogue,
  type RuleSetsInEffect,
  type SharedCheck,
} from "../../domain/language-layer/rule-sets-in-effect.ts";
import { SYMPTOM_CATALOGUE_SEGMENTS } from "../../domain/language-layer/symptom-catalogue-location.ts";
import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../domain/result.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/rule-set-facts.ts";
import { createRuleSetFacts } from "../../domain/rule-set/rule-set-facts.ts";
import type { RuleSetIdentity } from "../../domain/rule-set/rule-set-identity-types.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import type { BoundCatalogueOf } from "../ports/symptom-catalogue-repository.ts";

export type ListedRuleSet = {
  readonly ruleSet: RuleSetIdentity;
  readonly ruleSetRoot: AbsolutePath;
};

export type ToolRuleContent = {
  readonly tool: RuleSetsInEffect;
  readonly createRuleContent: (request: {
    readonly listed: readonly ListedRuleSet[];
  }) => Result<RuleSetsInEffect, SharedCheck | CatalogueReadFailure>;
};

type CatalogueReading = {
  readonly fileText: FileTextPort;
  readonly path: Pick<PathPort, "join">;
  readonly installRoot: AbsolutePath;
  readonly boundCatalogueOf: BoundCatalogueOf;
};

const readListedCatalogue = (
  request: CatalogueReading & { readonly tool: SymptomCatalogue; readonly listed: ListedRuleSet },
): Result<readonly RuleSetCatalogue[], CatalogueReadFailure> => {
  const { ruleSet, ruleSetRoot } = request.listed;
  const facts = createRuleSetFacts({ ruleSet });
  if (facts.filesRoot === "install-root") {
    return { outcome: "ok", value: [{ ruleSet, catalogue: request.tool }] };
  }
  const held = request.boundCatalogueOf({
    fileText: request.fileText,
    path: request.path,
    ruleSetRoot,
    ruleSet,
    installRoot: request.installRoot,
    inheritedRecordKinds: facts.sharedRecordKinds === "receives" ? request.tool.recordKinds : [],
  });
  if (held.outcome === "failed") {
    return held;
  }
  return {
    outcome: "ok",
    value: held.value.held === "catalogue" ? [{ ruleSet, catalogue: held.value.catalogue }] : [],
  };
};

export const createToolRuleContent = (
  request: CatalogueReading & { readonly tool: SymptomCatalogue },
): ToolRuleContent => ({
  tool: createToolRuleSetInEffect({ tool: request.tool }),
  createRuleContent: ({ listed }) => {
    const held = everyOk({
      entries: listed,
      resolve: (each) => readListedCatalogue({ ...request, listed: each }),
    });
    return held.outcome === "failed"
      ? held
      : createRuleSetsInEffect({ tool: request.tool, listed: held.value.flat() });
  },
});

export const readToolRuleContent = (
  request: CatalogueReading,
): Result<ToolRuleContent, RunLoadFailure> => {
  const path = request.path.join({
    segments: [request.installRoot, ...SYMPTOM_CATALOGUE_SEGMENTS],
  });
  const held = request.boundCatalogueOf({
    fileText: request.fileText,
    path: request.path,
    ruleSetRoot: request.installRoot,
    ruleSet: TOOL_RULE_SET,
    installRoot: request.installRoot,
    inheritedRecordKinds: [],
  });
  if (held.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        context: "catalogue",
        failure: {
          kind: "catalogue-not-read",
          path,
          reason: { reason: "unreadable", failure: held.error },
        },
      },
    };
  }
  return held.value.held === "catalogue"
    ? { outcome: "ok", value: createToolRuleContent({ ...request, tool: held.value.catalogue }) }
    : {
        outcome: "failed",
        error: {
          context: "catalogue",
          failure: { kind: "catalogue-not-read", path, reason: { reason: "absent" } },
        },
      };
};
