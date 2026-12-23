import type { ImportSpecifierSite } from "../../../../../application/ports/syntax/import-specifier-sites.ts";
import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import { mapImportToRepoPath } from "../../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type {
  Context,
  GeneratedFiles,
  Layer,
  LayerRole,
} from "../../../../../domain/settings/conventions.ts";
import {
  type FolderHolder,
  mapFileToDeepestHolder,
} from "../../../../../domain/settings/folder-holders.ts";
import { mapFileToGeneratedFiles } from "../../../../../domain/settings/generated.ts";
import { mapNodeToImportSpecifierSites } from "../import-specifier-sites.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../toolchain/typescript-parse.ts";
import { fileRoleOf, mapFileToFolderScope } from "./source-scope.ts";
import type { PieceHit, SourceObservers, WalkerPiece } from "./walker-piece.ts";

const SOURCE_FILE = /\.[cm]?[jt]sx?$/;

export type NamedHolder = FolderHolder & { readonly name: string };

export type ListedHolderImport<Holder extends NamedHolder> = {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly holder: Holder;
  readonly target: RepoPath;
  readonly targetHolder: Holder | undefined;
  readonly files: ReadonlySet<string>;
  readonly generated: readonly GeneratedFiles[];
};

export type JudgedFiles = "every file" | "source files";

export type DeclaredHolders = {
  readonly layers: readonly Layer[];
  readonly contexts: readonly Context[];
};

type ListedHolderImportRequest<Holder extends NamedHolder> = {
  readonly readHolders: (declared: DeclaredHolders) => readonly Holder[];
  readonly judgeHolder: (holder: Holder) => "judged" | "unjudged";
  readonly judgedFiles: JudgedFiles;
  readonly found: (sight: ListedHolderImport<Holder>) => string | undefined;
};

export const mapFileToJudgedHolder = <Holder extends NamedHolder>(request: {
  readonly holders: readonly Holder[];
  readonly judgeHolder: ListedHolderImportRequest<Holder>["judgeHolder"];
  readonly generated: readonly GeneratedFiles[];
  readonly file: RepoPath;
}): Holder | undefined => {
  const { holders, generated, file } = request;
  const holder = mapFileToDeepestHolder({ holders, file });
  if (holder === undefined || request.judgeHolder(holder) === "unjudged") return undefined;
  if (!SOURCE_FILE.test(file) || mapFileToFolderScope({ file }) === "generated") return undefined;
  return mapFileToGeneratedFiles({ generated, file }) === undefined ? holder : undefined;
};

export const createLayerRoleJudge =
  (roles: ReadonlySet<LayerRole>) =>
  (layer: Layer): "judged" | "unjudged" =>
    roles.has(layer.role) ? "judged" : "unjudged";

export const readDeclaredLayers = (declared: DeclaredHolders): readonly Layer[] => declared.layers;

export type HolderTarget<Holder extends NamedHolder> = {
  readonly target: RepoPath;
  readonly targetHolder: Holder | undefined;
  readonly specifier: string;
  readonly start: number;
};

export const mapSiteToHolderTarget = <Holder extends NamedHolder>(request: {
  readonly site: ImportSpecifierSite;
  readonly file: RepoPath;
  readonly files: ReadonlySet<string>;
  readonly holders: readonly Holder[];
}): HolderTarget<Holder> | undefined => {
  const { site, file, files, holders } = request;
  if (site.site === "computed") return undefined;
  const target = mapImportToRepoPath({ importer: file, specifier: site.text, files });
  return target === undefined
    ? undefined
    : {
        target,
        targetHolder: mapFileToDeepestHolder({ holders, file: target }),
        specifier: site.text,
        start: site.start,
      };
};

const createSiteHits = <Holder extends NamedHolder>(request: {
  readonly site: ImportSpecifierSite;
  readonly sight: Omit<ListedHolderImport<Holder>, "target" | "targetHolder">;
  readonly file: RepoPath;
  readonly holders: readonly Holder[];
  readonly found: ListedHolderImportRequest<Holder>["found"];
  readonly bindings: readonly CheckBinding[];
  readonly createAnchor: (request: { readonly position: number }) => Anchor;
}): readonly PieceHit[] => {
  const { sight } = request;
  const target = mapSiteToHolderTarget({ ...request, files: sight.files });
  if (target === undefined) return [];
  const found = request.found({
    ...sight,
    target: target.target,
    targetHolder: target.targetHolder,
  });
  if (found === undefined) return [];
  const anchor = request.createAnchor({ position: target.start });
  const snippet = `${sight.holder.name} imports ${found}: ${target.specifier}`;
  return request.bindings.map(({ address }) => ({ check: address, anchor, snippet }));
};

type ObservedFile<Holder extends NamedHolder> = {
  readonly syntaxApi: SyntaxApi;
  readonly file: RepoPath;
  readonly holder: Holder;
  readonly holders: readonly Holder[];
  readonly files: ReadonlySet<string>;
  readonly generated: readonly GeneratedFiles[];
  readonly bindings: readonly CheckBinding[];
  readonly found: ListedHolderImportRequest<Holder>["found"];
};

const createImportObservers = <Holder extends NamedHolder>(
  request: ObservedFile<Holder> & {
    readonly sourceFile: SyntaxTree;
    readonly createAnchor: (request: { readonly position: number }) => Anchor;
  },
): SourceObservers => {
  const { syntaxApi, holder, files, generated } = request;
  const hits: PieceHit[] = [];
  return {
    readNode: ({ node }) => {
      const sight = { syntaxApi, node, holder, files, generated };
      const sites = mapNodeToImportSpecifierSites({ syntaxApi, tree: request.sourceFile, node });
      hits.push(...sites.flatMap((site) => createSiteHits({ ...request, site, sight })));
    },
    readHits: () => hits,
  };
};

export const createListedHolderImportCheck = <Holder extends NamedHolder>(
  request: ListedHolderImportRequest<Holder>,
): WalkerPiece => ({
  createPreparedCheck: ({
    bindings,
    repository,
    syntaxApi,
    layers = [],
    contexts = [],
    uncheckedFiles = [],
    generated = [],
  }) => {
    const files: ReadonlySet<string> = new Set([...repository.files, ...uncheckedFiles]);
    const holders = request.readHolders({ layers, contexts });
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          const { judgeHolder, found } = request;
          const holder = mapFileToJudgedHolder({ holders, judgeHolder, generated, file });
          if (
            holder === undefined ||
            (request.judgedFiles === "source files" &&
              fileRoleOf({ file, testFiles: repository.testFiles }) === "test")
          ) {
            return { outcome: "ok", value: { kind: "skipped" } };
          }
          const observed = { syntaxApi, file, holder, holders, files, generated, bindings, found };
          return {
            outcome: "ok",
            value: {
              kind: "syntax",
              createObservers: (source) => createImportObservers({ ...observed, ...source }),
            },
          };
        },
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
});
