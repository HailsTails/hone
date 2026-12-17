import {
  createCheckAccessor,
  createRuleContent,
  type HeldCheck,
  mapChecksToHeldChecks,
  type SymptomUnheld,
} from "../../language-layer/rule-content.ts";
import type { Result } from "../../result.ts";
import { type ClauseChecks, createClauseChecks } from "./clause-checks.ts";
import type { UpgradeCatalogue } from "./version-one-clauses.ts";

export type HeldUpgradeContent = {
  readonly checks: readonly HeldCheck[];
  readonly clauseChecks: ClauseChecks<HeldCheck>;
};

export type UpgradeContent = {
  readonly catalogues: readonly UpgradeCatalogue[];
  readonly clauseChecks: ClauseChecks;
  readonly held: Result<HeldUpgradeContent, SymptomUnheld>;
};

export const createUpgradeContent = (request: {
  readonly catalogues: readonly UpgradeCatalogue[];
}): UpgradeContent => {
  const { catalogues } = request;
  const content = createRuleContent({ catalogues });
  const versionOneClauses = catalogues.map((catalogue) => catalogue.versionOneClauses);
  const held = mapChecksToHeldChecks({
    content,
    checks: catalogues.flatMap(({ catalogue }) => catalogue.checks),
  });
  return {
    catalogues,
    clauseChecks: createClauseChecks({ versionOneClauses, content }),
    held:
      held.outcome === "failed"
        ? held
        : {
            outcome: "ok",
            value: {
              checks: held.value,
              clauseChecks: createClauseChecks({
                versionOneClauses,
                content: { check: createCheckAccessor({ checks: held.value }) },
              }),
            },
          },
  };
};
