import { mapPathToFixturePlace } from "../../../../../domain/repository/fixture-files.ts";
import { mapImportToRepoPath } from "../../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { mapNodeToWrittenImports } from "../../runner/import-specifier-sites.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

const mapNodeToHits = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly syntaxApi: SyntaxApi;
  readonly tree: SyntaxTree;
  readonly node: SyntaxNode;
  readonly file: RepoPath;
  readonly fixtures: readonly string[];
  readonly files: ReadonlySet<string>;
  readonly createAnchor: (request: { readonly position: number }) => PieceHit["anchor"];
}): readonly PieceHit[] =>
  mapNodeToWrittenImports(request).flatMap(({ specifier: site }) => {
    if (site.site === "computed") return [];
    const target = mapImportToRepoPath({
      importer: request.file,
      specifier: site.text,
      files: request.files,
      reach: { reach: "relative" },
    });
    if (
      target === undefined ||
      mapPathToFixturePlace({ path: target, fixtures: request.fixtures }) === "checked"
    ) {
      return [];
    }
    return request.bindings.map((binding) => ({
      check: binding.address,
      anchor: request.createAnchor({ position: site.start }),
      snippet: `imports a fixture: ${site.text}`,
    }));
  });

export const check: WalkerPiece = {
  createPreparedCheck: ({
    bindings,
    repository,
    syntaxApi,
    fixtures = [],
    uncheckedFiles = [],
  }) => {
    const files: ReadonlySet<string> = new Set([...repository.files, ...uncheckedFiles]);
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          if (mapPathToFixturePlace({ path: file, fixtures }) === "fixture") {
            return { outcome: "ok", value: { kind: "skipped" } };
          }
          return {
            outcome: "ok",
            value: {
              kind: "syntax",
              createObservers: ({ sourceFile, createAnchor }) => {
                const hits: PieceHit[] = [];
                return {
                  readNode: ({ node }) => {
                    hits.push(
                      ...mapNodeToHits({
                        bindings,
                        syntaxApi,
                        tree: sourceFile,
                        node,
                        file,
                        fixtures,
                        files,
                        createAnchor,
                      }),
                    );
                  },
                  readHits: () => hits,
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
