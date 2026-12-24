import { z } from "zod";

import type { NamingOptions } from "../../../../domain/rule-set/check-options.ts";

type DeclaredNameKinds = readonly [
  "renamed-import",
  "renamed-export",
  "namespace-export",
  "namespace",
  "catch-parameter",
  "signature-parameter",
  "index-key",
  "mapped-key",
  "inferred-type",
];

export type DeclaredNameKind = DeclaredNameKinds[number];

export const DECLARED_NAME_KINDS: DeclaredNameKinds = [
  "renamed-import",
  "renamed-export",
  "namespace-export",
  "namespace",
  "catch-parameter",
  "signature-parameter",
  "index-key",
  "mapped-key",
  "inferred-type",
];

export type DeclaredNameFormat = {
  readonly pattern: keyof NamingOptions["patterns"];
  readonly label: string;
};

export const DECLARED_NAME_FORMATS: Readonly<Record<DeclaredNameKind, DeclaredNameFormat>> = {
  "renamed-import": { pattern: "defaultImport", label: "Import" },
  "renamed-export": { pattern: "defaultImport", label: "Export" },
  "namespace-export": { pattern: "namespaceImport", label: "Export" },
  namespace: { pattern: "type", label: "Namespace" },
  "catch-parameter": { pattern: "parameter", label: "Parameter" },
  "signature-parameter": { pattern: "parameter", label: "Parameter" },
  "index-key": { pattern: "parameter", label: "Parameter" },
  "mapped-key": { pattern: "type", label: "Type Parameter" },
  "inferred-type": { pattern: "type", label: "Type Parameter" },
};

type IdentifierNode = { readonly type: "Identifier"; readonly name: string };

export type DeclaredName = {
  readonly kind: DeclaredNameKind;
  readonly name: string;
  readonly node: IdentifierNode;
};

type DeclaringNodeTypes = readonly [
  "ImportSpecifier",
  "ExportSpecifier",
  "ExportAllDeclaration",
  "TSModuleDeclaration",
  "CatchClause",
  "TSFunctionType",
  "TSConstructorType",
  "TSMethodSignature",
  "TSCallSignatureDeclaration",
  "TSConstructSignatureDeclaration",
  "TSIndexSignature",
  "TSMappedType",
  "TSInferType",
];

export type DeclaringNodeType = DeclaringNodeTypes[number];

export const DECLARING_NODE_TYPES: DeclaringNodeTypes = [
  "ImportSpecifier",
  "ExportSpecifier",
  "ExportAllDeclaration",
  "TSModuleDeclaration",
  "CatchClause",
  "TSFunctionType",
  "TSConstructorType",
  "TSMethodSignature",
  "TSCallSignatureDeclaration",
  "TSConstructSignatureDeclaration",
  "TSIndexSignature",
  "TSMappedType",
  "TSInferType",
];

const identifierSchema = z.object({ type: z.literal("Identifier"), name: z.string() });

const isIdentifier = (candidate: unknown): candidate is IdentifierNode =>
  identifierSchema.safeParse(candidate).success;

const moduleExportNameSchema = z.union([
  identifierSchema.transform((node) => node.name),
  z.object({ type: z.literal("Literal"), value: z.string() }).transform((node) => node.value),
]);

const qualifiedNameSchema = z.object({
  type: z.literal("TSQualifiedName"),
  left: z.unknown(),
  right: z.unknown(),
});

const importSpecifierSchema = z.object({
  imported: identifierSchema.transform((node) => node.name),
  local: z.unknown(),
});

const exportSpecifierSchema = z.object({ local: moduleExportNameSchema, exported: z.unknown() });

const exportedSchema = z.object({ exported: z.unknown() });

const moduleDeclarationSchema = z.object({ kind: z.string(), id: z.unknown() });

const catchClauseSchema = z.object({ param: z.unknown() });

const signatureSchema = z.object({ params: z.array(z.unknown()) });

const restElementSchema = z.object({ type: z.literal("RestElement"), argument: z.unknown() });

const indexSignatureSchema = z.object({ parameters: z.array(z.unknown()) });

const mappedTypeSchema = z.object({ key: z.unknown() });

const inferTypeSchema = z.object({ typeParameter: z.object({ name: z.unknown() }) });

const RECEIVER_NAME = "this";

const DEFAULT_EXPORT_NAME = "default";

const createDeclaredNames = (request: {
  readonly kind: DeclaredNameKind;
  readonly nodes: readonly unknown[];
}): readonly DeclaredName[] =>
  request.nodes
    .filter(isIdentifier)
    .filter((node) => node.name !== RECEIVER_NAME)
    .map((node) => ({ kind: request.kind, name: node.name, node }));

const mapQualifiedNameToParts = (candidate: unknown): readonly unknown[] => {
  const qualified = qualifiedNameSchema.safeParse(candidate);
  return qualified.success
    ? [...mapQualifiedNameToParts(qualified.data.left), qualified.data.right]
    : [candidate];
};

const mapParameterToBinding = (candidate: unknown): unknown => {
  const rest = restElementSchema.safeParse(candidate);
  return rest.success ? rest.data.argument : candidate;
};

const mapSignatureToNames = (node: unknown): readonly DeclaredName[] => {
  const signature = signatureSchema.safeParse(node);
  return signature.success
    ? createDeclaredNames({
        kind: "signature-parameter",
        nodes: signature.data.params.map(mapParameterToBinding),
      })
    : [];
};

const mapImportSpecifierToNames = (node: unknown): readonly DeclaredName[] => {
  const specifier = importSpecifierSchema.safeParse(node);
  if (!specifier.success || specifier.data.imported === DEFAULT_EXPORT_NAME) return [];
  const { imported, local } = specifier.data;
  return createDeclaredNames({ kind: "renamed-import", nodes: [local] }).filter(
    (declared) => declared.name !== imported,
  );
};

const mapExportSpecifierToNames = (node: unknown): readonly DeclaredName[] => {
  const specifier = exportSpecifierSchema.safeParse(node);
  if (!specifier.success) return [];
  const { local, exported } = specifier.data;
  return createDeclaredNames({ kind: "renamed-export", nodes: [exported] }).filter(
    (declared) => declared.name !== local && declared.name !== DEFAULT_EXPORT_NAME,
  );
};

const mapModuleDeclarationToNames = (node: unknown): readonly DeclaredName[] => {
  const declaration = moduleDeclarationSchema.safeParse(node);
  return declaration.success && declaration.data.kind !== "global"
    ? createDeclaredNames({
        kind: "namespace",
        nodes: mapQualifiedNameToParts(declaration.data.id),
      })
    : [];
};

const mapExportAllToNames = (node: unknown): readonly DeclaredName[] => {
  const declaration = exportedSchema.safeParse(node);
  return declaration.success
    ? createDeclaredNames({ kind: "namespace-export", nodes: [declaration.data.exported] })
    : [];
};

const mapCatchClauseToNames = (node: unknown): readonly DeclaredName[] => {
  const clause = catchClauseSchema.safeParse(node);
  return clause.success
    ? createDeclaredNames({ kind: "catch-parameter", nodes: [clause.data.param] })
    : [];
};

const mapIndexSignatureToNames = (node: unknown): readonly DeclaredName[] => {
  const signature = indexSignatureSchema.safeParse(node);
  return signature.success
    ? createDeclaredNames({ kind: "index-key", nodes: signature.data.parameters })
    : [];
};

const mapMappedTypeToNames = (node: unknown): readonly DeclaredName[] => {
  const mapped = mappedTypeSchema.safeParse(node);
  return mapped.success
    ? createDeclaredNames({ kind: "mapped-key", nodes: [mapped.data.key] })
    : [];
};

const mapInferTypeToNames = (node: unknown): readonly DeclaredName[] => {
  const inferred = inferTypeSchema.safeParse(node);
  return inferred.success
    ? createDeclaredNames({ kind: "inferred-type", nodes: [inferred.data.typeParameter.name] })
    : [];
};

export const mapNodeToDeclaredNames = (request: {
  readonly nodeType: DeclaringNodeType;
  readonly node: unknown;
}): readonly DeclaredName[] => {
  const { node } = request;
  switch (request.nodeType) {
    case "ImportSpecifier":
      return mapImportSpecifierToNames(node);
    case "ExportSpecifier":
      return mapExportSpecifierToNames(node);
    case "ExportAllDeclaration":
      return mapExportAllToNames(node);
    case "TSModuleDeclaration":
      return mapModuleDeclarationToNames(node);
    case "CatchClause":
      return mapCatchClauseToNames(node);
    case "TSFunctionType":
    case "TSConstructorType":
    case "TSMethodSignature":
    case "TSCallSignatureDeclaration":
    case "TSConstructSignatureDeclaration":
      return mapSignatureToNames(node);
    case "TSIndexSignature":
      return mapIndexSignatureToNames(node);
    case "TSMappedType":
      return mapMappedTypeToNames(node);
    case "TSInferType":
      return mapInferTypeToNames(node);
  }
};
