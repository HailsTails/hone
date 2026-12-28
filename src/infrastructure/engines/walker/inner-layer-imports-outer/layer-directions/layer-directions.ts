import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { ImportForm } from "../../../../../domain/runner/written-import-types.ts";
import type { Layer } from "../../../../../domain/settings/conventions.ts";
import { mapFileToGeneratedFiles } from "../../../../../domain/settings/generated.ts";
import { mapLayersToReach } from "../../../../../domain/settings/layers.ts";
import {
  createDeclaredTargets,
  mapBindingToReach,
  type ReachingBinding,
  type TargetReach,
} from "../../runner/declared-import-reach.ts";
import { mapNodeToWrittenImports } from "../../runner/import-specifier-sites.ts";
import {
  type LayerReading,
  mapFileToLayeredScript,
  mapImportToTarget,
} from "../../runner/layered-imports.ts";
import type { PieceHit, WholeRunWalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

const DECLARED_TARGETS_EDITION: WrittenEdition = "2";

const mapImportToWrongTarget = (
  request: LayerReading & {
    readonly file: RepoPath;
    readonly layer: Layer;
    readonly specifier: string;
    readonly form: ImportForm["form"];
    readonly reach: TargetReach;
  },
): string | undefined => {
  const imported = mapImportToTarget(request);
  if (imported === undefined) return undefined;
  const { target, targetLayer } = imported;
  if (targetLayer === undefined) {
    return request.files.has(target) &&
      mapFileToGeneratedFiles({ generated: request.generated, file: target }) === undefined
      ? "a file in no layer"
      : undefined;
  }
  return mapLayersToReach({ importer: request.layer, target: targetLayer }) === "reached"
    ? undefined
    : `${targetLayer.name}, which it does not reach`;
};

const mapNodeToHits = (
  request: LayerReading & {
    readonly reaching: readonly ReachingBinding[];
    readonly syntaxApi: SyntaxApi;
    readonly tree: SyntaxTree;
    readonly node: SyntaxNode;
    readonly file: RepoPath;
    readonly layer: Layer;
    readonly createAnchor: (request: { readonly position: number }) => PieceHit["anchor"];
  },
): readonly PieceHit[] =>
  mapNodeToWrittenImports(request).flatMap(({ specifier: site, form }) => {
    if (site.site === "computed") return [];
    const wrongTargets = new Map(
      [...new Set(request.reaching.map(({ reach }) => reach))].map((reach) => [
        reach,
        mapImportToWrongTarget({ ...request, specifier: site.text, form, reach }),
      ]),
    );
    return request.reaching.flatMap(({ binding, reach }) => {
      const wrongTarget = wrongTargets.get(reach);
      return wrongTarget === undefined
        ? []
        : [
            {
              check: binding.address,
              anchor: request.createAnchor({ position: site.start }),
              snippet: `${request.layer.name} imports ${wrongTarget}: ${site.text}`,
            },
          ];
    });
  });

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
    const reaching = bindings.map((binding) =>
      mapBindingToReach({ binding, introducedIn: DECLARED_TARGETS_EDITION }),
    );
    const declaredTargets = createDeclaredTargets({ repository, syntaxApi, uncheckedFiles });
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          const layer = mapFileToLayeredScript({ layers, generated, file });
          if (layer === undefined) return { outcome: "ok", value: { kind: "skipped" } };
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
                        reaching,
                        declaredTargets,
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
