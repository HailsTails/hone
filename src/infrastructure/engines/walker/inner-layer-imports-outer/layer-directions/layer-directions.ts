import {
  type ImportReach,
  mapImportToRepoPath,
  type OwnPackage,
} from "../../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { GeneratedFiles, Layer } from "../../../../../domain/settings/conventions.ts";
import { mapFileToGeneratedFiles } from "../../../../../domain/settings/generated.ts";
import { mapFileToLayer } from "../../../../../domain/settings/layers.ts";
import { mapNodeToWrittenImports } from "../../runner/import-specifier-sites.ts";
import { createResolvedFileReader, type ReadResolvedFile } from "../../runner/import-targets.ts";
import { readOwnPackages } from "../../runner/own-packages.ts";
import { mapFileToScriptEligibility } from "../../runner/pieces/source-scope.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

const DECLARED_TARGETS_EDITION: WrittenEdition = "2";

type TargetReach = ImportReach["reach"];

type ReachingBinding = { readonly binding: CheckBinding; readonly reach: TargetReach };

type DeclaredTargets = {
  readonly ownPackages: readonly OwnPackage[];
  readonly readResolvedFile: ReadResolvedFile;
};

type LayerReading = {
  readonly layers: readonly Layer[];
  readonly generated: readonly GeneratedFiles[];
  readonly files: ReadonlySet<string>;
  readonly readDeclaredTargets: () => DeclaredTargets;
};

const mapBindingToReach = (binding: CheckBinding): ReachingBinding => ({
  binding,
  reach:
    mapEditionToReach({ edition: binding.edition, introducedIn: DECLARED_TARGETS_EDITION }) ===
    "reached"
      ? "declared"
      : "relative",
});

const createImportReach = (
  request: LayerReading & {
    readonly file: RepoPath;
    readonly specifier: string;
    readonly reach: TargetReach;
  },
): ImportReach => {
  if (request.reach === "relative") return { reach: "relative" };
  const { ownPackages, readResolvedFile } = request.readDeclaredTargets();
  return {
    reach: "declared",
    ownPackages,
    readResolvedFile: () => readResolvedFile({ file: request.file, specifier: request.specifier }),
  };
};

const mapImportToWrongTarget = (
  request: LayerReading & {
    readonly file: RepoPath;
    readonly layer: Layer;
    readonly specifier: string;
    readonly reach: TargetReach;
  },
): string | undefined => {
  const target = mapImportToRepoPath({
    importer: request.file,
    specifier: request.specifier,
    files: request.files,
    reach: createImportReach(request),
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
  mapNodeToWrittenImports(request).flatMap(({ specifier: site }) => {
    if (site.site === "computed") return [];
    const wrongTargets = new Map(
      [...new Set(request.reaching.map(({ reach }) => reach))].map((reach) => [
        reach,
        mapImportToWrongTarget({ ...request, specifier: site.text, reach }),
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
    const reaching = bindings.map(mapBindingToReach);
    const declaredTargets = new Map<"repository", DeclaredTargets>();
    const readDeclaredTargets = (): DeclaredTargets => {
      const known = declaredTargets.get("repository");
      if (known !== undefined) return known;
      const read = {
        ownPackages: readOwnPackages({ repository }),
        readResolvedFile: createResolvedFileReader({ repository, syntaxApi }),
      };
      declaredTargets.set("repository", read);
      return read;
    };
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
                        readDeclaredTargets,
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
