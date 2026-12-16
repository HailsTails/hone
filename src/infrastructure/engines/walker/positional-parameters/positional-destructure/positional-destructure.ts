import { typeScriptSourceEligibility } from "../../runner/pieces/source-scope.ts";
import { type SyntaxVisit, createSyntaxNodeCheck } from "../../runner/pieces/syntax-node-check.ts";

const MOST_POSITIONAL_NAMES = 5;

export const mapVisitToPositionalDestructureSight = ({
  syntaxApi,
  node,
  sourceFile,
}: SyntaxVisit) => {
  if (!syntaxApi.isArrayBindingPattern(node)) return undefined;
  const names = node.elements.filter((element) => !syntaxApi.isOmittedExpression(element));
  return names.length > MOST_POSITIONAL_NAMES
    ? { at: node, snippet: node.getText(sourceFile) }
    : undefined;
};

export const check = createSyntaxNodeCheck({
  eligibility: typeScriptSourceEligibility,
  found: mapVisitToPositionalDestructureSight,
});
