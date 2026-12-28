import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import {
  type ConfinedModule,
  type GlobalInvocation,
  type ListedBuiltIns,
  mapSpecifierToConfinement,
  mapSpecifierToParty,
  readConfiguredParties,
  readGlobalInvocation,
} from "../../runner/pieces/confinement.ts";
import { mapNodeToModuleMock } from "../../runner/pieces/module-mock-call.ts";
import { readUnboundRequireSpecifier } from "../../runner/pieces/node-built-in-import.ts";
import { sourceValueLookupOf } from "../../runner/pieces/source-bindings.ts";
import { joinSnippetLines } from "../../runner/pieces/source-snippet.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";

const MACHINE_MODULES: ListedBuiltIns = {
  kind: "listed",
  names: [
    "fs",
    "fs/promises",
    "child_process",
    "cluster",
    "net",
    "tls",
    "dgram",
    "http",
    "https",
    "http2",
    "dns",
    "dns/promises",
    "os",
  ],
  schemeOnly: ["node:sqlite"],
};
const MACHINE_GLOBALS: GlobalInvocation = {
  kind: "global-invocation",
  names: ["fetch", "WebSocket", "EventSource", "XMLHttpRequest"],
  receivers: ["globalThis", "window", "self"],
};

type ReadDeclarations = (node: SyntaxNode) => readonly SyntaxNode[];
type SiteRequest = {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly readDeclarations: ReadDeclarations;
};
type MachineSite =
  | { readonly kind: "import"; readonly specifier: string; readonly node: SyntaxNode }
  | { readonly kind: "global"; readonly name: string; readonly node: SyntaxNode };

const mapImportToLoadKind = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): "type-only" | "loaded" => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isImportDeclaration(node)) return "loaded";
  const clause = node.importClause;
  if (clause === undefined) return "loaded";
  if (clause.isTypeOnly) return "type-only";
  const named = clause.namedBindings;
  return clause.name === undefined &&
    named !== undefined &&
    syntaxApi.isNamedImports(named) &&
    named.elements.length > 0 &&
    named.elements.every((element) => element.isTypeOnly)
    ? "type-only"
    : "loaded";
};

const mapNodeToLoadedSpecifier = (request: SiteRequest): SyntaxNode | undefined => {
  const { syntaxApi, node, readDeclarations } = request;
  if (syntaxApi.isImportDeclaration(node))
    return mapImportToLoadKind(request) === "type-only" ? undefined : node.moduleSpecifier;
  if (syntaxApi.isImportEqualsDeclaration(node))
    return !node.isTypeOnly && syntaxApi.isExternalModuleReference(node.moduleReference)
      ? node.moduleReference.expression
      : undefined;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  if (node.expression.kind === syntaxApi.SyntaxKind.ImportKeyword)
    return mapNodeToModuleMock({ syntaxApi, node: node.parent, receiver: "vi" }) === undefined
      ? node.arguments[0]
      : undefined;
  return readUnboundRequireSpecifier({ syntaxApi, call: node, declarationsOf: readDeclarations });
};

const mapNodeToGlobalName = (request: SiteRequest): string | undefined => {
  const { syntaxApi, node, readDeclarations } = request;
  return readGlobalInvocation(
    { syntaxApi, node, declarationsOf: readDeclarations },
    MACHINE_GLOBALS,
  )?.text;
};

const mapNodeToMachineSite = (request: SiteRequest): MachineSite | undefined => {
  const specifier = mapNodeToLoadedSpecifier(request);
  if (specifier !== undefined)
    return request.syntaxApi.isStringLiteralLike(specifier)
      ? { kind: "import", specifier: specifier.text, node: request.node }
      : undefined;
  const name = mapNodeToGlobalName(request);
  return name === undefined ? undefined : { kind: "global", name, node: request.node };
};

const mapSiteToReachingBindings = (request: {
  readonly site: MachineSite;
  readonly checks: readonly ConfinedModule[];
  readonly mocked: ReadonlySet<string>;
  readonly stubbed: ReadonlySet<string>;
}): readonly CheckBinding[] => {
  const { site, checks } = request;
  if (site.kind === "global")
    return request.stubbed.has(site.name) ? [] : checks.map(({ binding }) => binding);
  const { specifier } = site;
  if (request.mocked.has(mapSpecifierToParty({ builtIns: MACHINE_MODULES, specifier }))) return [];
  const { packages, stdlib } = mapSpecifierToConfinement({
    parties: checks,
    reading: "every-form",
    builtIns: MACHINE_MODULES,
    specifier,
  });
  return stdlib.length > 0 ? stdlib : packages;
};

const mapMockTargetToSpecifier = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly target: SyntaxNode;
}): SyntaxNode | undefined => {
  const { syntaxApi, target } = request;
  return syntaxApi.isCallExpression(target) &&
    target.expression.kind === syntaxApi.SyntaxKind.ImportKeyword
    ? target.arguments[0]
    : target;
};

const mapNodeToMockedModuleName = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): string | undefined => {
  const [target] = mapNodeToModuleMock({ ...request, receiver: "vi" })?.arguments ?? [];
  if (target === undefined) return undefined;
  const specifier = mapMockTargetToSpecifier({ syntaxApi: request.syntaxApi, target });
  return specifier !== undefined && request.syntaxApi.isStringLiteralLike(specifier)
    ? mapSpecifierToParty({ builtIns: MACHINE_MODULES, specifier: specifier.text })
    : undefined;
};

const mapNodeToStubbedGlobalName = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): string | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node) || !syntaxApi.isPropertyAccessExpression(node.expression))
    return undefined;
  const { expression: receiver, name } = node.expression;
  const [stubbed] = node.arguments;
  return syntaxApi.isIdentifier(receiver) &&
    receiver.text === "vi" &&
    name.text === "stubGlobal" &&
    stubbed !== undefined &&
    syntaxApi.isStringLiteralLike(stubbed)
    ? stubbed.text
    : undefined;
};

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings, syntaxApi }) => {
    const configured = readConfiguredParties({ bindings, setting: "machinePackages" });
    if (configured.outcome === "failed") return configured;
    const checks = configured.value.map(({ binding, names }): ConfinedModule => ({
      binding,
      packageNames: names,
      reading: "every-form",
    }));
    return {
      outcome: "ok",
      value: {
        createFileCheck: () => ({
          outcome: "ok",
          value: {
            kind: "syntax",
            createObservers: ({ sourceFile, createAnchor }) => {
              const readDeclarations = sourceValueLookupOf({ syntaxApi, sourceFile });
              const sites: MachineSite[] = [];
              const mocked = new Set<string>();
              const stubbed = new Set<string>();
              return {
                readNode: ({ node }) => {
                  const mockedName = mapNodeToMockedModuleName({ syntaxApi, node });
                  if (mockedName !== undefined) mocked.add(mockedName);
                  const stubbedName = mapNodeToStubbedGlobalName({ syntaxApi, node });
                  if (stubbedName !== undefined) stubbed.add(stubbedName);
                  const site = mapNodeToMachineSite({ syntaxApi, node, readDeclarations });
                  if (site !== undefined) sites.push(site);
                },
                readHits: () =>
                  sites.flatMap((site): readonly PieceHit[] => {
                    const anchor = createAnchor({ position: site.node.getStart(sourceFile) });
                    const snippet = joinSnippetLines(site.node.getText(sourceFile));
                    return mapSiteToReachingBindings({ site, checks, mocked, stubbed }).map(
                      ({ address }) => ({ check: address, anchor, snippet }),
                    );
                  }),
              };
            },
          },
        }),
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
