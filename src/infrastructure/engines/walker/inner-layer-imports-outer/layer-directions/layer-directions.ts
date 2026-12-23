import { mapImportToRepoPath } from "../../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { GeneratedFiles, Layer } from "../../../../../domain/settings/conventions.ts";
import { mapFileToGeneratedFiles } from "../../../../../domain/settings/generated.ts";
import { mapFileToLayer } from "../../../../../domain/settings/layers.ts";
import { mapNodeToWrittenImports } from "../../runner/import-specifier-sites.ts";
import { mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

const SOURCE_FILE = /\.[cm]?[jt]sx?$/;

type LayerReading = {
  readonly layers: readonly Layer[];
  readonly generated: readonly GeneratedFiles[];
  readonly files: ReadonlySet<string>;
};

const mapImportToWrongTarget = (
  request: LayerReading & {
    readonly file: RepoPath;
    readonly layer: Layer;
    readonly specifier: string;
  },
): string | undefined => {
  const target = mapImportToRepoPath({
    importer: request.file,
    specifier: request.specifier,
    files: request.files,
  });
  if (target === undefined) return undefined;
  const targetLayer = mapFileToLayer({ layers: request.layers, file: target });
  if (targetLayer === undefined) {
    return request.files.has(target) &&
      mapFileToGeneratedFiles({ generated: request.generated, file: target }) === undefined
      ? "a file in no layer"
      : undefined;
  }
  return targetLayer.name === request.layer.name || request.layer.reaches.includes(targetLayer.name)
    ? undefined
    : `${targetLayer.name}, which it does not reach`;
};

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
): readonly PieceHit[] =>
  mapNodeToWrittenImports(request).flatMap(({ specifier: site }) => {
    if (site.site === "computed") return [];
    const wrongTarget = mapImportToWrongTarget({ ...request, specifier: site.text });
    if (wrongTarget === undefined) return [];
    const snippet = `${request.layer.name} imports ${wrongTarget}: ${site.text}`;
    return request.bindings.map((binding) => ({
      check: binding.address,
      anchor: request.createAnchor({ position: site.start }),
      snippet,
    }));
  });

export const check: WalkerPiece = {
  createPreparedCheck: ({
    bindings,
    repository,
    syntaxApi,
    layers = [],
    uncheckedFiles = [],
    generated = [],
  }) => {
    const files: ReadonlySet<string> = new Set([...repository.files, ...uncheckedFiles]);
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          const layer = mapFileToLayer({ layers, file });
          if (
            layer === undefined ||
            !SOURCE_FILE.test(file) ||
            mapFileToFolderScope({ file }) === "generated" ||
            mapFileToGeneratedFiles({ generated, file }) !== undefined
          ) {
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
