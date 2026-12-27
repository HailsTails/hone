import { mapImportToRepoPath } from "../../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import {
  createDeclaredTargets,
  createImportReach,
  type DeclaredTargets,
} from "../../runner/declared-import-reach.ts";
import { sourceValueLookupOf } from "../../runner/pieces/source-bindings.ts";
import { mapFileToRole, mapTestFileToKind } from "../../runner/pieces/source-scope.ts";
import type { WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import { mapCallToOperations } from "./called-operations.ts";
import { mapNodeToCaseCount } from "./test-cases.ts";
import { createOperationsReader, type ReadOperations } from "./traced-operations.ts";
import { createValueSources } from "./value-sources.ts";

const findOwnFile = (request: {
  readonly file: RepoPath;
  readonly specifier: string;
  readonly files: ReadonlySet<string>;
  readonly testFiles: TestFiles;
  readonly declaredTargets: DeclaredTargets;
}): RepoPath | undefined => {
  const target = mapImportToRepoPath({
    importer: request.file,
    specifier: request.specifier,
    files: request.files,
    reach: createImportReach({
      ...request,
      form: "import-from",
      reach: "declared",
      mapFileToHolding: () => "held",
    }),
  });
  return target !== undefined &&
    mapFileToRole({ file: target, testFiles: request.testFiles }) === "source"
    ? target
    : undefined;
};

const countOperations = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly nodes: readonly SyntaxNode[];
  readonly readOperations: ReadOperations;
}): number =>
  new Set(request.nodes.flatMap((node) => mapCallToOperations({ ...request, node }))).size;

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings, repository, syntaxApi, uncheckedFiles = [] }) => {
    const { testFiles } = repository;
    const files: ReadonlySet<string> = new Set([...repository.files, ...uncheckedFiles]);
    const declaredTargets = createDeclaredTargets({ repository, syntaxApi, uncheckedFiles });
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          if (mapTestFileToKind({ file, testFiles }) === "unit") {
            return { outcome: "ok", value: { kind: "skipped" } };
          }
          return {
            outcome: "ok",
            value: {
              kind: "syntax",
              createObservers: ({ sourceFile, createAnchor }) => {
                const nodes: SyntaxNode[] = [];
                return {
                  readNode: ({ node }) => {
                    nodes.push(node);
                  },
                  readHits: () => {
                    const readDeclarations = sourceValueLookupOf({ syntaxApi, sourceFile });
                    const cases = nodes.reduce(
                      (counted, node) =>
                        counted + mapNodeToCaseCount({ syntaxApi, node, readDeclarations }),
                      0,
                    );
                    if (cases === 0) return [];
                    const operations = countOperations({
                      nodes,
                      syntaxApi,
                      readOperations: createOperationsReader({
                        syntaxApi,
                        sources: createValueSources({ syntaxApi, sourceFile, readDeclarations }),
                        findOwnFile: ({ specifier }) =>
                          findOwnFile({ file, specifier, files, testFiles, declaredTargets }),
                      }),
                    });
                    return cases <= operations
                      ? []
                      : bindings.map(({ address }) => ({
                          check: address,
                          anchor: createAnchor({ position: 0 }),
                          snippet: `test cases: ${cases}, operations of our own code called: ${operations}`,
                        }));
                  },
                };
              },
            },
          };
        },
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
