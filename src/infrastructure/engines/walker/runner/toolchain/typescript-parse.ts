import type typescript from "typescript";

export type SyntaxApi = typeof typescript;
export type SyntaxTree = typescript.SourceFile;
export type SyntaxNode = typescript.Node;
export type Signature = typescript.Signature;
export type SignatureDeclaration = typescript.SignatureDeclaration;
export type Program = typescript.Program;
export type CompilerHost = typescript.CompilerHost;
export type Type = typescript.Type;
export type Expression = typescript.Expression;
export type TypeChecker = typescript.TypeChecker;
export type TypeReference = typescript.TypeReference;
export type CommentRange = typescript.CommentRange;
export type Statement = typescript.Statement;
export type Identifier = typescript.Identifier;
export type ImportClause = typescript.ImportClause;
export type ImportDeclaration = typescript.ImportDeclaration;
export type ImportEqualsDeclaration = typescript.ImportEqualsDeclaration;
export type ImportSpecifier = typescript.ImportSpecifier;
export type CallExpression = typescript.CallExpression;
export type PropertyAccessExpression = typescript.PropertyAccessExpression;
export type ExportDeclaration = typescript.ExportDeclaration;
export type ExportSpecifier = typescript.ExportSpecifier;
export type ExportAssignment = typescript.ExportAssignment;
export type Diagnostic = typescript.Diagnostic;
export type CompilerOptions = typescript.CompilerOptions;
export type CustomTransformers = typescript.CustomTransformers;
export type ProjectReference = typescript.ProjectReference;
export type ParseConfigHost = typescript.ParseConfigHost;
export type ModuleResolutionHost = typescript.ModuleResolutionHost;
export type TsConfigSourceFile = typescript.TsConfigSourceFile;

export type TypeScriptParsePort = {
  readonly syntaxApi: SyntaxApi;
  readonly parse: (request: { readonly fileName: string; readonly source: string }) => SyntaxTree;
  readonly children: (request: { readonly node: SyntaxNode }) => readonly SyntaxNode[];
};

export type TypeScriptModules = {
  readonly typescript: () => Promise<{ readonly default: SyntaxApi }>;
};

export const defaultTypeScriptModules: TypeScriptModules = {
  typescript: () => import("typescript"),
};
