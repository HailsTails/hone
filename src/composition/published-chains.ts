import type { PublishedChain } from "../domain/language-layer/published-chain.ts";
import type { Chain } from "../domain/language-layer/rule-chain.ts";
import type { RuleSetsInEffect } from "../domain/language-layer/rule-sets-in-effect.ts";
import type { Result } from "../domain/result.ts";

export type PublishedChainContent = Pick<
  RuleSetsInEffect,
  "check" | "symptom" | "rule" | "case" | "principle"
>;

const listHeld = <Held>(request: {
  readonly reads: readonly Result<Held, unknown>[];
}): readonly Held[] => request.reads.flatMap((read) => (read.outcome === "ok" ? [read.value] : []));

const mapChainToPublished = (request: {
  readonly content: PublishedChainContent;
  readonly chain: Chain;
}): readonly PublishedChain[] => {
  const { content, chain } = request;
  switch (chain.kind) {
    case "check": {
      const check = content.check(chain.check);
      const symptom = content.symptom(chain.symptom.symptom);
      return check.outcome === "ok" && symptom.outcome === "ok"
        ? [{ kind: "check", check: check.value, symptom: symptom.value }]
        : [];
    }
    case "symptom": {
      const symptom = content.symptom(chain.symptom.symptom);
      return symptom.outcome === "failed"
        ? []
        : [
            {
              kind: "symptom",
              symptom: symptom.value,
              checks: listHeld({ reads: chain.checks.map(content.check) }),
            },
          ];
    }
    case "rule": {
      const rule = content.rule(chain.rule);
      return rule.outcome === "failed"
        ? []
        : [
            {
              kind: "rule",
              rule: rule.value,
              cases: listHeld({ reads: chain.cases.map(content.case) }),
              symptoms: listHeld({ reads: chain.symptoms.map(content.symptom) }),
            },
          ];
    }
    case "case": {
      const owing = content.case(chain.case);
      return owing.outcome === "failed"
        ? []
        : [
            {
              kind: "case",
              case: owing.value,
              symptoms: listHeld({ reads: chain.symptoms.map(content.symptom) }),
            },
          ];
    }
    case "principle": {
      const principle = content.principle(chain.principle);
      return principle.outcome === "failed"
        ? []
        : [
            {
              kind: "principle",
              principle: principle.value,
              rules: listHeld({ reads: chain.rules.map(content.rule) }),
              cases: listHeld({ reads: chain.cases.map(content.case) }),
              symptoms: listHeld({ reads: chain.symptoms.map(content.symptom) }),
            },
          ];
    }
  }
};

export const mapRuleChainsToPublishedChains = (request: {
  readonly content: PublishedChainContent;
  readonly chains: readonly Chain[];
}): readonly PublishedChain[] =>
  request.chains.flatMap((chain) => mapChainToPublished({ content: request.content, chain }));
