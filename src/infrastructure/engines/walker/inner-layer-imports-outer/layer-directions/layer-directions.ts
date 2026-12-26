import {
  type ImportReach,
  mapImportToRepoPath,
  type OwnPackage,
} from "../../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { ImportForm } from "../../../../../domain/runner/written-import-types.ts";
import type { GeneratedFiles, Layer } from "../../../../../domain/settings/conventions.ts";
import { mapFileToGeneratedFiles } from "../../../../../domain/settings/generated.ts";
import { mapFileToLayer } from "../../../../../domain/settings/layers.ts";
import { mapNodeToWrittenImports } from "../../runner/import-specifier-sites.ts";
import {
  createResolvedModuleReader,
  type ReadResolvedModule,
} from "../../runner/import-targets.ts";
import { readOwnPackages } from "../../runner/own-packages.ts";
import { mapFileToScriptEligibility } from "../../runner/pieces/source-scope.ts";
import type { PieceHit, WalkerPiece, WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

const DECLARED_TARGETS_EDITION: WrittenEdition = "2";

type TargetReach = ImportReach["reach"];

type ReachingBinding = { readonly binding: CheckBinding; readonly reach: TargetReach };

type DeclaredTargets = {
  readonly readOwnPackages: () => readonly OwnPackage[];
  readonly readResolvedModule: ReadResolvedModule;
};

type LayerReading = {
  readonly layers: readonly Layer[];
  readonly generated: readonly GeneratedFiles[];
  readonly files: ReadonlySet<string>;
  readonly declaredTargets: DeclaredTargets;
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
    readonly form: ImportForm["form"];
    readonly reach: TargetReach;
  },
): ImportReach => {
  if (request.reach === "relative") return { reach: "relative" };
  const { readOwnPackages, readResolvedModule } = request.declaredTargets;
  const { file, specifier, form, layers, generated } = request;
  return {
    reach: "declared",
    readOwnPackages,
    readResolvedModule: () => readResolvedModule({ file, specifier, form }),
    mapFileToHolding: ({ file: target }) =>
      mapFileToLayer({ layers, file: target }) === undefined &&
      mapFileToGeneratedFiles({ generated, file: target }) === undefined
        ? "unheld"
        : "held",
  };
};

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

const createDeclaredTargets = (request: {
  readonly repository: WalkerRepository;
  readonly syntaxApi: SyntaxApi;
  readonly uncheckedFiles: readonly RepoPath[];
}): DeclaredTargets => {
  const { repository, syntaxApi } = request;
  const ownPackages = new Map<"repository", readonly OwnPackage[]>();
  const resolvedModuleReaders = new Map<"repository", ReadResolvedModule>();
  return {
    readOwnPackages: () => {
      const known = ownPackages.get("repository");
      if (known !== undefined) return known;
      const read = readOwnPackages({
        disk: repository.disk,
        files: [...repository.files, ...request.uncheckedFiles],
      });
      ownPackages.set("repository", read);
      return read;
    },
    readResolvedModule: (target) => {
      const known = resolvedModuleReaders.get("repository");
      if (known !== undefined) return known(target);
      const reader = createResolvedModuleReader({ repository, syntaxApi });
      resolvedModuleReaders.set("repository", reader);
      return reader(target);
    },
  };
};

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
