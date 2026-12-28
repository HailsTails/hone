import { mapPathToFixturePlace } from "../../../../../domain/repository/fixture-files.ts";
import { mapImportToRepoPath } from "../../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { ImportForm } from "../../../../../domain/runner/written-import-types.ts";
import type { FolderFixtures } from "../../../../../domain/settings/folder-fixtures.ts";
import {
  createDeclaredTargets,
  createImportReach,
  type DeclaredTargets,
  mapBindingToReach,
  type ReachingBinding,
  type TargetReach,
} from "../../runner/declared-import-reach.ts";
import { mapNodeToWrittenImports } from "../../runner/import-specifier-sites.ts";
import type { PieceHit, WholeRunWalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

const DECLARED_TARGETS_EDITION: WrittenEdition = "2";

type FixtureReading = {
  readonly fixtures: readonly FolderFixtures[];
  readonly files: ReadonlySet<string>;
  readonly declaredTargets: DeclaredTargets;
};

const mapImportToFixtureTarget = (
  request: FixtureReading & {
    readonly file: RepoPath;
    readonly specifier: string;
    readonly form: ImportForm["form"];
    readonly reach: TargetReach;
  },
): "fixture" | "other" => {
  const target = mapImportToRepoPath({
    importer: request.file,
    specifier: request.specifier,
    files: request.files,
    reach: createImportReach({
      ...request,
      mapFileToHolding: ({ file }) =>
        mapPathToFixturePlace({ path: file, fixtures: request.fixtures }) === "fixture"
          ? "held"
          : "unheld",
    }),
  });
  return target !== undefined &&
    mapPathToFixturePlace({ path: target, fixtures: request.fixtures }) === "fixture"
    ? "fixture"
    : "other";
};

const mapNodeToHits = (
  request: FixtureReading & {
    readonly reaching: readonly ReachingBinding[];
    readonly syntaxApi: SyntaxApi;
    readonly tree: SyntaxTree;
    readonly node: SyntaxNode;
    readonly file: RepoPath;
    readonly createAnchor: (request: { readonly position: number }) => PieceHit["anchor"];
  },
): readonly PieceHit[] =>
  mapNodeToWrittenImports(request).flatMap(({ specifier: site, form }) => {
    if (site.site === "computed") return [];
    const targets = new Map(
      [...new Set(request.reaching.map(({ reach }) => reach))].map((reach) => [
        reach,
        mapImportToFixtureTarget({ ...request, specifier: site.text, form, reach }),
      ]),
    );
    return request.reaching.flatMap(({ binding, reach }) =>
      targets.get(reach) === "fixture"
        ? [
            {
              check: binding.address,
              anchor: request.createAnchor({ position: site.start }),
              snippet: `imports a fixture: ${site.text}`,
            },
          ]
        : [],
    );
  });

export const check: WholeRunWalkerPiece = {
  createPreparedCheck: ({
    bindings,
    repository,
    syntaxApi,
    fixtures = [],
    uncheckedFiles = [],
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
                        reaching,
                        declaredTargets,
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
