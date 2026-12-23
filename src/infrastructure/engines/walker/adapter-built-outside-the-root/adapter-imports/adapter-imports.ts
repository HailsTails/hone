import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Layer, LayerRole } from "../../../../../domain/settings/conventions.ts";
import { mapHoldersToReach } from "../../../../../domain/settings/folder-holders.ts";
import {
  mapNodeToImportedNames,
  mapNodeToImportSpecifierSites,
} from "../../runner/import-specifier-sites.ts";
import {
  createLayerRoleJudge,
  mapFileToJudgedHolder,
  mapSiteToHolderTarget,
} from "../../runner/pieces/listed-holder-import-check.ts";
import { fileRoleOf } from "../../runner/pieces/source-scope.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type {
  Identifier,
  SyntaxApi,
  SyntaxNode,
  SyntaxTree,
} from "../../runner/toolchain/typescript-parse.ts";

const JUDGED_ROLES: ReadonlySet<LayerRole> = new Set(["domain", "application"]);

type AdapterImport = {
  readonly names: readonly string[];
  readonly adapters: Layer;
  readonly specifier: string;
};

type CalleeSite = { readonly name: string; readonly position: number };

const mapNodeToAdapterImports = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly tree: SyntaxTree;
  readonly node: SyntaxNode;
  readonly file: RepoPath;
  readonly files: ReadonlySet<string>;
  readonly layers: readonly Layer[];
  readonly layer: Layer;
}): readonly AdapterImport[] => {
  const names = mapNodeToImportedNames({ ...request, form: "value" });
  return mapNodeToImportSpecifierSites(request).flatMap((site): readonly AdapterImport[] => {
    const imported = mapSiteToHolderTarget({ ...request, holders: request.layers, site });
    const adapters = imported?.targetHolder;
    if (imported === undefined || adapters === undefined || adapters.role !== "adapters") {
      return [];
    }
    return mapHoldersToReach({ importer: request.layer, target: adapters }) === "reached"
      ? [{ names, adapters, specifier: imported.specifier }]
      : [];
  });
};

const mapExpressionToRootName = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly expression: SyntaxNode;
}): Identifier | undefined => {
  const { syntaxApi, expression } = request;
  if (syntaxApi.isIdentifier(expression)) return expression;
  return syntaxApi.isPropertyAccessExpression(expression)
    ? mapExpressionToRootName({ syntaxApi, expression: expression.expression })
    : undefined;
};

const mapNodeToCalleeSites = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly tree: SyntaxTree;
  readonly node: SyntaxNode;
}): readonly CalleeSite[] => {
  const { syntaxApi, tree, node } = request;
  const callee =
    syntaxApi.isCallExpression(node) || syntaxApi.isNewExpression(node)
      ? node.expression
      : syntaxApi.isTaggedTemplateExpression(node)
        ? node.tag
        : undefined;
  if (callee === undefined) return [];
  const root = mapExpressionToRootName({ syntaxApi, expression: callee });
  return root === undefined ? [] : [{ name: root.text, position: root.getStart(tree) }];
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
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          const layer = mapFileToJudgedHolder({
            judgeHolder: createLayerRoleJudge(JUDGED_ROLES),
            holders: layers,
            generated,
            file,
          });
          if (
            layer === undefined ||
            fileRoleOf({ file, testFiles: repository.testFiles }) === "test"
          ) {
            return { outcome: "ok", value: { kind: "skipped" } };
          }
          return {
            outcome: "ok",
            value: {
              kind: "syntax",
              createObservers: ({ sourceFile, createAnchor }) => {
                const imports: AdapterImport[] = [];
                const callees: CalleeSite[] = [];
                return {
                  readNode: ({ node }) => {
                    const request = { syntaxApi, tree: sourceFile, node };
                    imports.push(
                      ...mapNodeToAdapterImports({ ...request, file, files, layers, layer }),
                    );
                    callees.push(...mapNodeToCalleeSites(request));
                  },
                  readHits: () => {
                    const byName = new Map(
                      imports.flatMap((imported) =>
                        imported.names.map((name): readonly [string, AdapterImport] => [
                          name,
                          imported,
                        ]),
                      ),
                    );
                    return callees.flatMap((callee): readonly PieceHit[] => {
                      const imported = byName.get(callee.name);
                      if (imported === undefined) return [];
                      const anchor = createAnchor({ position: callee.position });
                      const snippet = `${layer.name} calls ${callee.name} from ${imported.adapters.name}: ${imported.specifier}`;
                      return bindings.map(({ address }) => ({ check: address, anchor, snippet }));
                    });
                  },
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
