import type { LayerRole } from "../../../../../domain/settings/conventions.ts";
import type { ConfinedModule, ReportConfinedUse } from "../../runner/pieces/confinement.ts";
import { sourceValueLookupOf } from "../../runner/pieces/source-bindings.ts";
import { joinSnippetLines } from "../../runner/pieces/source-snippet.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

export const TEXT_CHECK = "text-past-its-reader#parse-or-stringify";

export type ImportSide = "ours" | "outside";

type TextReach = "text-module" | "text-verb" | "unreached";

type Site = {
  readonly syntaxApi: SyntaxApi;
  readonly declarationsOf: (node: SyntaxNode) => readonly SyntaxNode[];
  readonly mapSpecifierToSide: (specifier: string) => ImportSide;
};

const TEXT_VERBS: ReadonlySet<string> = new Set(["parse", "stringify"]);

const mapImportToReach = (
  site: Site,
  request: { readonly declaration: SyntaxNode; readonly imported: string },
): TextReach => {
  const { syntaxApi, mapSpecifierToSide } = site;
  const importDeclaration = syntaxApi.findAncestor(
    request.declaration,
    syntaxApi.isImportDeclaration,
  );
  if (
    importDeclaration === undefined ||
    !syntaxApi.isStringLiteralLike(importDeclaration.moduleSpecifier) ||
    mapSpecifierToSide(importDeclaration.moduleSpecifier.text) === "ours"
  )
    return "unreached";
  if (request.imported === "default") return "text-module";
  return TEXT_VERBS.has(request.imported) ? "text-verb" : "unreached";
};

const mapDeclarationToReach = (site: Site, declaration: SyntaxNode): TextReach => {
  const { syntaxApi, mapSpecifierToSide } = site;
  if (syntaxApi.isImportClause(declaration) || syntaxApi.isNamespaceImport(declaration))
    return mapImportToReach(site, { declaration, imported: "default" });
  if (syntaxApi.isImportSpecifier(declaration))
    return mapImportToReach(site, {
      declaration,
      imported: (declaration.propertyName ?? declaration.name).text,
    });
  if (
    syntaxApi.isImportEqualsDeclaration(declaration) &&
    syntaxApi.isExternalModuleReference(declaration.moduleReference) &&
    syntaxApi.isStringLiteralLike(declaration.moduleReference.expression)
  )
    return mapSpecifierToSide(declaration.moduleReference.expression.text) === "outside"
      ? "text-module"
      : "unreached";
  return "unreached";
};

const mapNameToReach = (site: Site, name: SyntaxNode): TextReach => {
  const declarations = site.declarationsOf(name);
  if (declarations.length === 0)
    return site.syntaxApi.isIdentifier(name) && name.text === "JSON" ? "text-module" : "unreached";
  return (
    declarations
      .map((declaration) => mapDeclarationToReach(site, declaration))
      .find((reach) => reach !== "unreached") ?? "unreached"
  );
};

const readMember = (site: Site, node: SyntaxNode) => {
  const { syntaxApi } = site;
  if (syntaxApi.isPropertyAccessExpression(node))
    return { receiver: node.expression, name: node.name.text };
  if (
    syntaxApi.isElementAccessExpression(node) &&
    syntaxApi.isStringLiteralLike(node.argumentExpression)
  )
    return { receiver: node.expression, name: node.argumentExpression.text };
  return undefined;
};

const mapReceiverToReach = (site: Site, receiver: SyntaxNode): TextReach => {
  if (site.syntaxApi.isIdentifier(receiver)) return mapNameToReach(site, receiver);
  const member = readMember(site, receiver);
  if (
    member === undefined ||
    member.name !== "JSON" ||
    !site.syntaxApi.isIdentifier(member.receiver) ||
    member.receiver.text !== "globalThis"
  )
    return "unreached";
  return site.declarationsOf(member.receiver).length === 0 ? "text-module" : "unreached";
};

const readMemberUse = (site: Site, node: SyntaxNode): SyntaxNode | undefined => {
  const member = readMember(site, node);
  if (member === undefined || !TEXT_VERBS.has(member.name)) return undefined;
  return mapReceiverToReach(site, member.receiver) === "text-module" ? node : undefined;
};

const readVerbUse = (site: Site, node: SyntaxNode): SyntaxNode | undefined => {
  const { syntaxApi } = site;
  if (!syntaxApi.isIdentifier(node)) return undefined;
  if (syntaxApi.isImportSpecifier(node.parent)) return undefined;
  return mapNameToReach(site, node) === "text-verb" ? node : undefined;
};

const readTakenVerb = (site: Site, node: SyntaxNode): SyntaxNode | undefined => {
  const { syntaxApi } = site;
  if (!syntaxApi.isBindingElement(node) || !syntaxApi.isObjectBindingPattern(node.parent))
    return undefined;
  const declaration = node.parent.parent;
  const property = node.propertyName ?? node.name;
  if (
    !syntaxApi.isVariableDeclaration(declaration) ||
    declaration.initializer === undefined ||
    !(syntaxApi.isIdentifier(property) || syntaxApi.isStringLiteralLike(property)) ||
    !TEXT_VERBS.has(property.text)
  )
    return undefined;
  return mapReceiverToReach(site, declaration.initializer) === "text-module" ? node : undefined;
};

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
  const site: Site = {
    syntaxApi,
    declarationsOf: sourceValueLookupOf({ syntaxApi, sourceFile }),
    mapSpecifierToSide,
  };
  return {
    readNode: (node: SyntaxNode) => {
      if (texts.length === 0) return;
      const use = readMemberUse(site, node) ?? readVerbUse(site, node) ?? readTakenVerb(site, node);
      if (use === undefined) return;
      report({
        bindings: texts.map(({ binding }) => binding),
        position: use.getStart(sourceFile),
        evidence: {
          snippet: `text parsed or built outside its adapter: ${joinSnippetLines(use.getText(sourceFile))}`,
        },
      });
    },
  };
};
