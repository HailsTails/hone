import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Layer, LayerRole } from "../../../../../domain/settings/conventions.ts";
import { mapFileToGeneratedFiles } from "../../../../../domain/settings/generated.ts";
import { mapLayersToReach } from "../../../../../domain/settings/layers.ts";
import { createDeclaredTargets, type TargetReach } from "../../runner/declared-import-reach.ts";
import {
  mapNodeToImportedValueNames,
  mapNodeToWrittenImports,
} from "../../runner/import-specifier-sites.ts";
import {
  type LayerReading,
  mapFileToLayeredScript,
  mapImportToTarget,
} from "../../runner/layered-imports.ts";
import { fileRoleOf } from "../../runner/pieces/source-scope.ts";
import { calleeRootOf } from "../../runner/pieces/syntax-callee-root.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

const JUDGED_ROLES: ReadonlySet<LayerRole> = new Set(["domain", "application"]);

const ADAPTER_TARGET_REACH: TargetReach = "declared";

type AdapterImport = {
  readonly names: readonly string[];
  readonly adapters: Layer;
  readonly specifier: string;
};

type CalleeSite = { readonly name: string; readonly position: number };

const mapNodeToAdapterImports = (
  request: LayerReading & {
    readonly syntaxApi: SyntaxApi;
    readonly tree: SyntaxTree;
    readonly node: SyntaxNode;
    readonly file: RepoPath;
    readonly layer: Layer;
  },
): readonly AdapterImport[] => {
  const names = mapNodeToImportedValueNames(request);
  return mapNodeToWrittenImports(request).flatMap(
    ({ specifier, form }): readonly AdapterImport[] => {
      if (specifier.site === "computed") return [];
      const imported = mapImportToTarget({
        ...request,
        specifier: specifier.text,
        form,
        reach: ADAPTER_TARGET_REACH,
      });
      const adapters = imported?.targetLayer;
      if (
        imported === undefined ||
        adapters === undefined ||
        adapters.role !== "adapters" ||
        mapFileToGeneratedFiles({ generated: request.generated, file: imported.target }) !==
          undefined
      ) {
        return [];
      }
      return mapLayersToReach({ importer: request.layer, target: adapters }) === "reached"
        ? [{ names, adapters, specifier: specifier.text }]
        : [];
    },
  );
};

const mapNodeToCallee = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isCallExpression(node) || syntaxApi.isNewExpression(node)) return node.expression;
  return syntaxApi.isTaggedTemplateExpression(node) ? node.tag : undefined;
};

const mapNodeToCalleeSites = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly tree: SyntaxTree;
  readonly node: SyntaxNode;
}): readonly CalleeSite[] => {
  const { syntaxApi, tree, node } = request;
  const callee = mapNodeToCallee({ syntaxApi, node });
  if (callee === undefined) return [];
  const root = calleeRootOf({ syntaxApi, node: callee });
  return root === undefined ? [] : [{ name: root.text, position: root.getStart(tree) }];
};

const mapCalleesToHits = (request: {
  readonly bindings: readonly { readonly address: PieceHit["check"] }[];
  readonly layer: Layer;
  readonly imports: readonly AdapterImport[];
  readonly callees: readonly CalleeSite[];
  readonly createAnchor: (request: { readonly position: number }) => PieceHit["anchor"];
}): readonly PieceHit[] => {
  const byName = new Map(
    request.imports.flatMap((imported) =>
      imported.names.map((name): readonly [string, AdapterImport] => [name, imported]),
    ),
  );
  const calledRoots = new Map(request.callees.map((callee) => [callee.position, callee]));
  return [...calledRoots.values()].flatMap((callee): readonly PieceHit[] => {
    const imported = byName.get(callee.name);
    if (imported === undefined) return [];
    const anchor = request.createAnchor({ position: callee.position });
    const snippet = `${request.layer.name} calls ${callee.name} from ${imported.adapters.name}: ${imported.specifier}`;
    return request.bindings.map(({ address }) => ({ check: address, anchor, snippet }));
  });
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
    const declaredTargets = createDeclaredTargets({ repository, syntaxApi, uncheckedFiles });
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          const layer = mapFileToLayeredScript({ layers, generated, file });
          if (
            layer === undefined ||
            !JUDGED_ROLES.has(layer.role) ||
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
                      ...mapNodeToAdapterImports({
                        ...request,
                        file,
                        files,
                        layers,
                        generated,
                        declaredTargets,
                        layer,
                      }),
                    );
                    callees.push(...mapNodeToCalleeSites(request));
                  },
                  readHits: () =>
                    mapCalleesToHits({ bindings, layer, imports, callees, createAnchor }),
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
