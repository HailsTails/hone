import { resolveWalkerCheckOptions } from "../../../../../domain/rule-set/check-options.ts";
import { typeScriptSourceEligibility } from "../../runner/pieces/source-scope.ts";
import { type SyntaxVisit, createSyntaxNodeCheck } from "../../runner/pieces/syntax-node-check.ts";
import type { WalkerPiece } from "../../runner/pieces/walker-piece.ts";

export const mapVisitToPositionalDestructureSight = ({
  syntaxApi,
  node,
  sourceFile,
  maximumEntries,
}: SyntaxVisit & { readonly maximumEntries: number }) => {
  if (!syntaxApi.isArrayBindingPattern(node)) return undefined;
  const entries = node.elements.filter((element) => !syntaxApi.isOmittedExpression(element));
  return entries.length > maximumEntries
    ? { at: node, snippet: node.getText(sourceFile) }
    : undefined;
};

export const check: WalkerPiece = {
  createCheck: (request) => {
    const resolved = request.bindings.map((binding) => ({
      binding,
      options: resolveWalkerCheckOptions({ address: binding.address }),
    }));
    const unresolved = resolved.find(({ options }) => options.kind === "none");
    if (unresolved !== undefined)
      return {
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          pieceRoot: unresolved.binding.pieceRoot,
          detail: `${unresolved.binding.address} has no fixed maximum of entries`,
        },
      };
    const maximumEntries = Math.min(
      ...resolved.flatMap(({ options }) =>
        options.kind === "positional-destructure" ? [options.maximumEntries] : [],
      ),
    );
    return createSyntaxNodeCheck({
      eligibility: typeScriptSourceEligibility,
      found: (visit) => mapVisitToPositionalDestructureSight({ ...visit, maximumEntries }),
    }).createCheck(request);
  },
};
