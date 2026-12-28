import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import {
  findTestFileNames,
  type TestFileNames,
  type TestFiles,
} from "../../../../../domain/settings/test-files.ts";
import { mapFileToRole, mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import { TS_OR_TSX_EXTENSION } from "../../runner/pieces/ts-or-tsx-file.ts";
import type { WholeRunWalkerPiece } from "../../runner/pieces/walker-piece.ts";

type TestFilesRequest = { readonly file: RepoPath; readonly testFiles: TestFiles };

const mapFileToProductionEligibility = (request: TestFilesRequest): "eligible" | "skipped" => {
  const directories = request.file.split("/").slice(0, -1);
  if (
    (!request.file.endsWith(".ts") && !request.file.endsWith(".tsx")) ||
    mapFileToRole(request) === "test" ||
    request.file.endsWith(".d.ts") ||
    directories.includes("__tests__") ||
    mapFileToFolderScope({ file: request.file }) === "generated"
  )
    return "skipped";
  return "eligible";
};

const mapFileToTestSiblings = (request: {
  readonly file: RepoPath;
  readonly names: TestFileNames;
}): readonly string[] =>
  request.names.suffixes.map((suffix) =>
    request.file.replace(TS_OR_TSX_EXTENSION, (extension) => `.${suffix}${extension}`),
  );

const createMissingSiblingSnippet = (names: TestFileNames): string =>
  `missing co-located *.${names.suffixes[0]}.ts(x) sibling`;

export const check: WholeRunWalkerPiece = {
  createPreparedCheck: ({ bindings, repository, syntaxApi }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) => {
        const { testFiles } = repository;
        if (mapFileToProductionEligibility({ file, testFiles }) === "skipped") {
          return { outcome: "ok", value: { kind: "skipped" } };
        }
        return {
          outcome: "ok",
          value: {
            kind: "syntax",
            createObservers: ({ sourceFile, createAnchor }) => {
              const hasRuntimeExport = sourceFile.statements.some((statement) => {
                if (syntaxApi.isExportAssignment(statement)) return true;
                const modifierKinds = (
                  syntaxApi.canHaveModifiers(statement)
                    ? (syntaxApi.getModifiers(statement) ?? [])
                    : []
                ).map((modifier) => modifier.kind);
                if (
                  [
                    syntaxApi.SyntaxKind.VariableStatement,
                    syntaxApi.SyntaxKind.FunctionDeclaration,
                    syntaxApi.SyntaxKind.ClassDeclaration,
                    syntaxApi.SyntaxKind.EnumDeclaration,
                  ].includes(statement.kind) &&
                  modifierKinds.includes(syntaxApi.SyntaxKind.ExportKeyword) &&
                  !modifierKinds.includes(syntaxApi.SyntaxKind.DeclareKeyword)
                )
                  return true;
                return (
                  syntaxApi.isExportDeclaration(statement) &&
                  !statement.isTypeOnly &&
                  statement.exportClause !== undefined &&
                  syntaxApi.isNamedExports(statement.exportClause) &&
                  statement.exportClause.elements.some((specifier) => !specifier.isTypeOnly)
                );
              });
              const names = findTestFileNames({ file, testFiles });
              const siblings = mapFileToTestSiblings({ file, names });
              const hasSibling = repository.files.some((candidate) => siblings.includes(candidate));
              return {
                readHits: () =>
                  hasRuntimeExport && !hasSibling
                    ? bindings.map((binding) => ({
                        check: binding.address,
                        anchor: createAnchor({ position: 0 }),
                        snippet: createMissingSiblingSnippet(names),
                      }))
                    : [],
              };
            },
          },
        };
      },
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
