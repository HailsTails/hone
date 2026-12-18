import type { RuleTester } from "oxlint/plugins-dev";

import { reusedTypescriptEslintRules } from "../../runner/toolchain/reused-typescript-eslint-rules.ts";

const rule = reusedTypescriptEslintRules.rules["naming-convention"];

type OxlintRule = Parameters<RuleTester["run"]>[1];
type NamingContext = Parameters<NonNullable<OxlintRule["create"]>>[0];
type RuleContext = Parameters<NonNullable<typeof rule>["create"]>[0];

export default {
  meta: { name: "hone-oxlint-naming", version: "0.0.0-local" },
  rules:
    rule === undefined
      ? {}
      : {
          "naming-convention": {
            ...rule,
            create: (context: NamingContext) => {
              const parserServices = {
                esTreeNodeToTSNodeMap: new WeakMap<object, object>(),
                tsNodeToESTreeNodeMap: new WeakMap<object, object>(),
              };
              const sourceCode = { parserServices };
              Object.setPrototypeOf(sourceCode, context.sourceCode);
              const ruleContext: object = { sourceCode };
              Object.setPrototypeOf(ruleContext, context);
              return rule.create(ruleContext as RuleContext);
            },
          },
        },
};
