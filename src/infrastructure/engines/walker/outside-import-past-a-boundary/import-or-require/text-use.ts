import type { LayerRole } from "../../../../../domain/settings/conventions.ts";
import type { ConfinedModule, ReportConfinedUse } from "../../runner/pieces/confinement.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

export const TEXT_CHECK = "text-past-its-reader#parse-or-stringify";

export type ImportSide = "ours" | "outside";

const TEXT_VERBS: ReadonlySet<string> = new Set(["parse", "stringify"]);

export const createTextReader = ({
  parties,
  role,
  testFile,
  syntaxApi,
  sourceFile,
  report,
  mapSpecifierToSide,
}: {
  readonly parties: readonly ConfinedModule[];
  readonly role: LayerRole | undefined;
  readonly testFile: "eligible" | "skipped";
  readonly syntaxApi: SyntaxApi;
  readonly sourceFile: SyntaxTree;
  readonly report: ReportConfinedUse;
  readonly mapSpecifierToSide: (specifier: string) => ImportSide;
}) => {
  const texts =
    role === "adapters" || role === "root" || testFile === "eligible"
      ? []
      : parties.filter(({ binding }) => binding.address === TEXT_CHECK);
  const outsideModules = new Set<string>(["JSON"]);
  const outsideVerbs = new Set<string>();
  const readImport = (node: SyntaxNode) => {
    if (
      !syntaxApi.isImportDeclaration(node) ||
      !syntaxApi.isStringLiteralLike(node.moduleSpecifier) ||
      node.importClause === undefined ||
      node.importClause.isTypeOnly ||
      mapSpecifierToSide(node.moduleSpecifier.text) === "ours"
    )
      return;
    const { name, namedBindings } = node.importClause;
    if (name !== undefined) outsideModules.add(name.text);
    if (namedBindings === undefined) return;
    if (syntaxApi.isNamespaceImport(namedBindings)) {
      outsideModules.add(namedBindings.name.text);
      return;
    }
    namedBindings.elements
      .filter((element) => !element.isTypeOnly)
      .filter((element) => TEXT_VERBS.has((element.propertyName ?? element.name).text))
      .forEach((element) => outsideVerbs.add(element.name.text));
  };
  const readCall = (node: SyntaxNode) => {
    if (!syntaxApi.isCallExpression(node)) return;
    const callee = node.expression;
    const reached = syntaxApi.isIdentifier(callee)
      ? outsideVerbs.has(callee.text)
      : syntaxApi.isPropertyAccessExpression(callee) &&
        syntaxApi.isIdentifier(callee.expression) &&
        outsideModules.has(callee.expression.text) &&
        TEXT_VERBS.has(callee.name.text);
    if (!reached) return;
    report({
      bindings: texts.map(({ binding }) => binding),
      position: node.getStart(sourceFile),
      evidence: {
        snippet: `text parsed or built outside its adapter: ${callee.getText(sourceFile)}`,
      },
    });
  };
  return {
    readNode: (node: SyntaxNode) => {
      if (texts.length === 0) return;
      readImport(node);
      readCall(node);
    },
  };
};
