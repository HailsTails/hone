import { typeScriptSourceEligibility } from "../../runner/pieces/source-scope.ts";
import { type SyntaxVisit, syntaxNodeCheck } from "../../runner/pieces/syntax-node-check.ts";

export const mapVisitToDebuggerSight = ({
  syntaxApi,
  node,
}: Pick<SyntaxVisit, "syntaxApi" | "node">) =>
  syntaxApi.isDebuggerStatement(node) ? { at: node, snippet: "debugger" } : undefined;

export const check = syntaxNodeCheck({
  eligibility: typeScriptSourceEligibility,
  found: mapVisitToDebuggerSight,
});
