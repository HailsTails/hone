import { typeScriptSourceEligibility } from "../../runner/pieces/source-scope.ts";
import { type SyntaxVisit, createSyntaxNodeCheck } from "../../runner/pieces/syntax-node-check.ts";
import { withoutParentheses } from "../../runner/pieces/syntax-parentheses.ts";

const mapNodeToImmediateBuilder = ({
  syntaxApi,
  node,
}: Pick<SyntaxVisit, "syntaxApi" | "node">) => {
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const callee = withoutParentheses({ syntaxApi, node: node.expression });
  if (!syntaxApi.isCallExpression(callee)) return undefined;
  return callee.arguments.some((argument) =>
    syntaxApi.isObjectLiteralExpression(withoutParentheses({ syntaxApi, node: argument })),
  )
    ? callee
    : undefined;
};

export const mapVisitToCallOfACallSight = (visit: SyntaxVisit) => {
  const builder = mapNodeToImmediateBuilder(visit);
  if (builder === undefined) return undefined;
  if (mapNodeToImmediateBuilder({ syntaxApi: visit.syntaxApi, node: builder }) !== undefined)
    return undefined;
  return { at: builder, snippet: builder.expression.getText(visit.sourceFile) };
};

export const check = createSyntaxNodeCheck({
  eligibility: typeScriptSourceEligibility,
  found: mapVisitToCallOfACallSight,
});
