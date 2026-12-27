import { mapImportToRepoPath } from "../../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { ImportForm } from "../../../../../domain/runner/written-import-types.ts";
import type { GeneratedFiles, Layer } from "../../../../../domain/settings/conventions.ts";
import { mapFileToGeneratedFiles } from "../../../../../domain/settings/generated.ts";
import { mapFileToLayer } from "../../../../../domain/settings/layers.ts";
import {
  createDeclaredTargets,
  createImportReach,
  type DeclaredTargets,
  mapBindingToReach,
  type ReachingBinding,
  type TargetReach,
} from "../../runner/declared-import-reach.ts";
import { mapNodeToWrittenImports } from "../../runner/import-specifier-sites.ts";
import { mapFileToScriptEligibility } from "../../runner/pieces/source-scope.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

const DECLARED_TARGETS_EDITION: WrittenEdition = "2";

type LayerReading = {
  readonly layers: readonly Layer[];
  readonly generated: readonly GeneratedFiles[];
  readonly files: ReadonlySet<string>;
  readonly declaredTargets: DeclaredTargets;
};

const mapFileToHolding = (request: LayerReading & { readonly file: RepoPath }): "held" | "unheld" =>
  mapFileToLayer({ layers: request.layers, file: request.file }) === undefined &&
  mapFileToGeneratedFiles({ generated: request.generated, file: request.file }) === undefined
    ? "unheld"
    : "held";

const mapImportToWrongTarget = (
  request: LayerReading & {
    readonly file: RepoPath;
    readonly layer: Layer;
    readonly specifier: string;
    readonly form: ImportForm["form"];
    readonly reach: TargetReach;
  },
): string | undefined => {
  const target = mapImportToRepoPath({
    importer: request.file,
    specifier: request.specifier,
    files: request.files,
    reach: createImportReach({
      ...request,
      mapFileToHolding: ({ file }) => mapFileToHolding({ ...request, file }),
    }),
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
    const reaching = bindings.map((binding) =>
      mapBindingToReach({ binding, introducedIn: DECLARED_TARGETS_EDITION }),
    );
    const declaredTargets = createDeclaredTargets({ repository, syntaxApi, uncheckedFiles });
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          const layer = mapFileToLayer({ layers, file });
          if (
            layer === undefined ||
            mapFileToScriptEligibility({ file }) === "skipped" ||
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
