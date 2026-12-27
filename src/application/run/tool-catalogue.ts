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
import type { RuleSetsFailure } from "../../domain/rule-set/rule-sets-failure.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import type { BoundCatalogueOf } from "../ports/symptom-catalogue-repository.ts";

export type ReadRuleSetRoot = (request: {
  readonly ruleSet: RuleSetIdentity;
}) => Result<AbsolutePath, RuleSetsFailure>;

export type ToolRuleContent = {
  readonly tool: RuleSetsInEffect;
  readonly createRuleContent: (request: {
    readonly listed: readonly RuleSetIdentity[];
    readonly readRuleSetRoot: ReadRuleSetRoot;
  }) => Result<RuleSetsInEffect, SharedCheck | CatalogueReadFailure | RuleSetsFailure>;
};

export type CatalogueReading = {
  readonly fileText: FileTextPort;
  readonly path: Pick<PathPort, "join">;
  readonly installRoot: AbsolutePath;
  readonly boundCatalogueOf: BoundCatalogueOf;
};

const readListedCatalogue = (
  request: CatalogueReading & {
    readonly tool: SymptomCatalogue;
    readonly ruleSet: RuleSetIdentity;
    readonly readRuleSetRoot: ReadRuleSetRoot;
  },
): Result<readonly RuleSetCatalogue[], CatalogueReadFailure | RuleSetsFailure> => {
  const { ruleSet } = request;
  const ruleSetRoot = request.readRuleSetRoot({ ruleSet });
  if (ruleSetRoot.outcome === "failed") {
    return ruleSetRoot;
  }
  if (createRuleSetFacts({ ruleSet }).filesRoot === "install-root") {
    return { outcome: "ok", value: [{ ruleSet, catalogue: request.tool }] };
  }
  const held = request.boundCatalogueOf({
    fileText: request.fileText,
    path: request.path,
    ruleSetRoot: ruleSetRoot.value,
    ruleSet,
    installRoot: request.installRoot,
    inheritedRecordKinds: request.tool.recordKinds,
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
  get tool() {
    return createToolRuleSetInEffect({ tool: request.tool });
  },
  createRuleContent: ({ listed, readRuleSetRoot }) => {
    const held = everyOk({
      entries: listed,
      resolve: (ruleSet) => readListedCatalogue({ ...request, ruleSet, readRuleSetRoot }),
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
