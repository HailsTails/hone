import { mapImportToRepoPath } from "../../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { Layer } from "../../../../../domain/settings/conventions.ts";
import { mapFileToLayer } from "../../../../../domain/settings/layers.ts";
import { mapNodeToImportSpecifierSites } from "../../runner/import-specifier-sites.ts";
import { folderScope } from "../../runner/pieces/source-scope.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

const TYPESCRIPT_FILE = /\.[cm]?tsx?$/;

type LayerReading = {
  readonly layers: readonly Layer[];
  readonly files: ReadonlySet<string>;
};

const mapImportToOuterLayer = (
  request: LayerReading & {
    readonly file: RepoPath;
    readonly layer: Layer;
    readonly specifier: string;
  },
): Layer | undefined => {
  const target = mapImportToRepoPath({
    importer: request.file,
    specifier: request.specifier,
    files: request.files,
  });
  const targetLayer =
    target === undefined ? undefined : mapFileToLayer({ layers: request.layers, file: target });
  return targetLayer === undefined ||
    targetLayer.name === request.layer.name ||
    request.layer.reaches.includes(targetLayer.name)
    ? undefined
    : targetLayer;
};

const mapNodeToHits = (
  request: LayerReading & {
    readonly bindings: readonly CheckBinding[];
    readonly syntaxApi: SyntaxApi;
    readonly tree: SyntaxTree;
    readonly node: SyntaxNode;
    readonly file: RepoPath;
    readonly layer: Layer;
    readonly anchorAt: (request: { readonly position: number }) => PieceHit["anchor"];
  },
): readonly PieceHit[] =>
  mapNodeToImportSpecifierSites(request).flatMap((site) => {
    if (site.site === "computed") return [];
    const outer = mapImportToOuterLayer({ ...request, specifier: site.text });
    if (outer === undefined) return [];
    const snippet = `${request.layer.name} imports ${outer.name}, which it does not reach: ${site.text}`;
    return request.bindings.map((binding) => ({
      check: binding.address,
      anchor: request.anchorAt({ position: site.start }),
      snippet,
    }));
  });

export const check: WalkerPiece = {
  prepare: ({ bindings, repository, syntaxApi, layers = [] }) => {
    const files: ReadonlySet<string> = new Set(repository.files);
    return {
      outcome: "ok",
      value: {
        prepareFile: ({ file }) => {
          const layer = mapFileToLayer({ layers, file });
          if (
            layer === undefined ||
            !TYPESCRIPT_FILE.test(file) ||
            folderScope({ file }) === "generated"
          ) {
            return { outcome: "ok", value: { kind: "skipped" } };
          }
          return {
            outcome: "ok",
            value: {
              kind: "syntax",
              begin: ({ sourceFile, anchorAt }) => {
                const hits: PieceHit[] = [];
                return {
                  enter: ({ node }) => {
                    hits.push(
                      ...mapNodeToHits({
                        bindings,
                        syntaxApi,
                        tree: sourceFile,
                        node,
                        file,
                        layer,
                        layers,
                        files,
                        anchorAt,
                      }),
                    );
                  },
                  finish: () => hits,
                };
              },
            },
          };
        },
        finish: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
