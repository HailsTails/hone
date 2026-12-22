import type { ImportSpecifierSite } from "../../../../../application/ports/syntax/import-specifier-sites.ts";
import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import { mapImportToRepoPath } from "../../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type {
  GeneratedFiles,
  Layer,
  LayerRole,
} from "../../../../../domain/settings/conventions.ts";
import { mapFileToGeneratedFiles } from "../../../../../domain/settings/generated.ts";
import { mapFileToLayer } from "../../../../../domain/settings/layers.ts";
import { mapNodeToImportSpecifierSites } from "../import-specifier-sites.ts";
import type { SyntaxApi, SyntaxNode } from "../toolchain/typescript-parse.ts";
import { fileRoleOf, mapFileToFolderScope } from "./source-scope.ts";
import type { PieceHit, WalkerPiece } from "./walker-piece.ts";

const SOURCE_FILE = /\.[cm]?[jt]sx?$/;

export type LayeredImport = {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly layer: Layer;
  readonly target: RepoPath;
  readonly targetLayer: Layer | undefined;
  readonly files: ReadonlySet<string>;
  readonly generated: readonly GeneratedFiles[];
};

export type JudgedFiles = "every file" | "source files";

type LayeredImportRequest = {
  readonly judgedRoles: ReadonlySet<LayerRole>;
  readonly judgedFiles: JudgedFiles;
  readonly found: (sight: LayeredImport) => string | undefined;
};

export const mapFileToJudgedLayer = (request: {
  readonly judgedRoles: ReadonlySet<LayerRole>;
  readonly layers: readonly Layer[];
  readonly generated: readonly GeneratedFiles[];
  readonly file: RepoPath;
}): Layer | undefined => {
  const { judgedRoles, layers, generated, file } = request;
  const layer = mapFileToLayer({ layers, file });
  if (layer === undefined || !judgedRoles.has(layer.role)) return undefined;
  if (!SOURCE_FILE.test(file) || mapFileToFolderScope({ file }) === "generated") return undefined;
  return mapFileToGeneratedFiles({ generated, file }) === undefined ? layer : undefined;
};

export type ImportTarget = {
  readonly target: RepoPath;
  readonly targetLayer: Layer | undefined;
  readonly specifier: string;
  readonly start: number;
};

export const mapSiteToImportTarget = (request: {
  readonly site: ImportSpecifierSite;
  readonly file: RepoPath;
  readonly files: ReadonlySet<string>;
  readonly layers: readonly Layer[];
}): ImportTarget | undefined => {
  const { site, file, files, layers } = request;
  if (site.site === "computed") return undefined;
  const target = mapImportToRepoPath({ importer: file, specifier: site.text, files });
  return target === undefined
    ? undefined
    : {
        target,
        targetLayer: mapFileToLayer({ layers, file: target }),
        specifier: site.text,
        start: site.start,
      };
};

const createSiteHits = (request: {
  readonly site: ImportSpecifierSite;
  readonly sight: Omit<LayeredImport, "target" | "targetLayer">;
  readonly file: RepoPath;
  readonly layers: readonly Layer[];
  readonly found: LayeredImportRequest["found"];
  readonly bindings: readonly CheckBinding[];
  readonly createAnchor: (request: { readonly position: number }) => Anchor;
}): readonly PieceHit[] => {
  const { sight } = request;
  const target = mapSiteToImportTarget({ ...request, files: sight.files });
  if (target === undefined) return [];
  const found = request.found({
    ...sight,
    target: target.target,
    targetLayer: target.targetLayer,
  });
  if (found === undefined) return [];
  const anchor = request.createAnchor({ position: target.start });
  const snippet = `${sight.layer.name} imports ${found}: ${target.specifier}`;
  return request.bindings.map(({ address }) => ({ check: address, anchor, snippet }));
};

export const createLayeredImportCheck = (request: LayeredImportRequest): WalkerPiece => ({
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
          const layer = mapFileToJudgedLayer({
            judgedRoles: request.judgedRoles,
            layers,
            generated,
            file,
          });
          if (
            layer === undefined ||
            (request.judgedFiles === "source files" &&
              fileRoleOf({ file, testFiles: repository.testFiles }) === "test")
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
                    const sight = { syntaxApi, node, layer, files, generated };
                    hits.push(
                      ...mapNodeToImportSpecifierSites({
                        syntaxApi,
                        tree: sourceFile,
                        node,
                      }).flatMap((site) =>
                        createSiteHits({
                          site,
                          sight,
                          file,
                          layers,
                          found: request.found,
                          bindings,
                          createAnchor,
                        }),
                      ),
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
});
