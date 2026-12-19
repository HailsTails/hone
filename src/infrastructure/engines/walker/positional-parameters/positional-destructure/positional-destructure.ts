import { positionalDestructureOptions } from "../../../../../domain/rule-set/check-options.ts";
import { typeScriptSourceEligibility } from "../../runner/pieces/source-scope.ts";
import { type SyntaxVisit, createSyntaxNodeCheck } from "../../runner/pieces/syntax-node-check.ts";

const { maximumEntries } = positionalDestructureOptions;

export const mapVisitToPositionalDestructureSight = ({
  syntaxApi,
  node,
  sourceFile,
}: SyntaxVisit) => {
  if (!syntaxApi.isArrayBindingPattern(node)) return undefined;
  const entries = node.elements.filter((element) => !syntaxApi.isOmittedExpression(element));
  return entries.length > maximumEntries
    ? { at: node, snippet: node.getText(sourceFile) }
    : undefined;
};

export const check = createSyntaxNodeCheck({
  eligibility: typeScriptSourceEligibility,
  found: mapVisitToPositionalDestructureSight,
});
