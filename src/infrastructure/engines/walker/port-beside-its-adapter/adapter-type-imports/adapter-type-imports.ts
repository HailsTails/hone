import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { Layer } from "../../../../../domain/settings/conventions.ts";
import { mapFileToJudgedLayer, mapImportToAdapters } from "../../runner/adapter-targets.ts";
import { createDeclaredTargets } from "../../runner/declared-import-reach.ts";
import {
  mapNodeToImportedNames,
  mapNodeToWrittenImports,
} from "../../runner/import-specifier-sites.ts";
import type { LayerReading } from "../../runner/layered-imports.ts";
import type { PieceHit, WholeRunWalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

const mapNodeToHits = (
  request: LayerReading & {
    readonly bindings: readonly CheckBinding[];
    readonly syntaxApi: SyntaxApi;
    readonly tree: SyntaxTree;
    readonly node: SyntaxNode;
    readonly file: RepoPath;
    readonly layer: Layer;
    readonly createAnchor: (request: { readonly position: number }) => PieceHit["anchor"];
  },
): readonly PieceHit[] => {
  const names = mapNodeToImportedNames({ ...request, form: "type", naming: "imported" });
  if (names.length === 0) return [];
  return mapNodeToWrittenImports(request).flatMap(({ specifier, form }): readonly PieceHit[] => {
    if (specifier.site === "computed") return [];
    const adapters = mapImportToAdapters({ ...request, specifier: specifier.text, form });
    if (adapters === undefined) return [];
    const anchor = request.createAnchor({ position: specifier.start });
    const snippet = `${request.layer.name} imports types ${names.join(", ")} from ${adapters.name}: ${specifier.text}`;
    return request.bindings.map(({ address }) => ({ check: address, anchor, snippet }));
  });
};

export const check: WholeRunWalkerPiece = {
  createPreparedCheck: ({
    bindings,
    repository,
    syntaxApi,
    layers = [],
    uncheckedFiles = [],
    generated = [],
  }) => {
    const files: ReadonlySet<string> = new Set([...repository.files, ...uncheckedFiles]);
    const declaredTargets = createDeclaredTargets({ repository, syntaxApi, uncheckedFiles });
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          const layer = mapFileToJudgedLayer({
            layers,
            generated,
            file,
            testFiles: repository.testFiles,
          });
          if (layer === undefined) {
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
                        layer,
                        layers,
                        generated,
                        files,
                        declaredTargets,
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
