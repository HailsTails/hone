import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import { mapNodeToModuleMock } from "../../runner/pieces/module-mock-call.ts";
import { stringListCheckSettings } from "../../runner/pieces/piece-check-settings.ts";
import { sourceValueLookupOf } from "../../runner/pieces/source-bindings.ts";
import { mapTestFileToKind, testFileEligibility } from "../../runner/pieces/source-scope.ts";
import { joinSnippetLines } from "../../runner/pieces/source-snippet.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";

const NODE_SCHEME = "node:";
const MACHINE_BUILT_INS: ReadonlySet<string> = new Set([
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
]);
const MACHINE_SCHEME_ONLY_BUILT_INS: ReadonlySet<string> = new Set(["sqlite"]);
const MACHINE_GLOBALS: ReadonlySet<string> = new Set([
  "fetch",
  "WebSocket",
  "EventSource",
  "XMLHttpRequest",
]);
const GLOBAL_RECEIVERS: ReadonlySet<string> = new Set(["globalThis", "window", "self"]);

type ReadDeclarations = (node: SyntaxNode) => readonly SyntaxNode[];
type SiteRequest = {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly readDeclarations: ReadDeclarations;
};
type MachineSite =
  | { readonly kind: "import"; readonly specifier: string; readonly node: SyntaxNode }
  | { readonly kind: "global"; readonly node: SyntaxNode };
type MachineCheck = { readonly binding: CheckBinding; readonly packages: readonly string[] };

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
  const callee = node.expression;
  const loads =
    (callee.kind === syntaxApi.SyntaxKind.ImportKeyword &&
      mapNodeToModuleMock({ syntaxApi, node: node.parent, receiver: "vi" }) === undefined) ||
    (syntaxApi.isIdentifier(callee) &&
      callee.text === "require" &&
      readDeclarations(callee).length === 0);
  return loads ? node.arguments[0] : undefined;
};

const mapNodeToGlobalCall = (request: SiteRequest): SyntaxNode | undefined => {
  const { syntaxApi, node, readDeclarations } = request;
  if (!syntaxApi.isCallExpression(node) && !syntaxApi.isNewExpression(node)) return undefined;
  const callee = node.expression;
  if (syntaxApi.isIdentifier(callee))
    return MACHINE_GLOBALS.has(callee.text) && readDeclarations(callee).length === 0
      ? node
      : undefined;
  if (!syntaxApi.isPropertyAccessExpression(callee)) return undefined;
  const receiver = callee.expression;
  return MACHINE_GLOBALS.has(callee.name.text) &&
    syntaxApi.isIdentifier(receiver) &&
    GLOBAL_RECEIVERS.has(receiver.text) &&
    readDeclarations(receiver).length === 0
    ? node
    : undefined;
};

const mapNodeToMachineSite = (request: SiteRequest): MachineSite | undefined => {
  const specifier = mapNodeToLoadedSpecifier(request);
  if (specifier !== undefined)
    return request.syntaxApi.isStringLiteralLike(specifier)
      ? { kind: "import", specifier: specifier.text, node: request.node }
      : undefined;
  const reference = mapNodeToGlobalCall(request);
  return reference === undefined ? undefined : { kind: "global", node: reference };
};

const mapSpecifierToModuleName = (specifier: string): string =>
  specifier.startsWith(NODE_SCHEME) ? specifier.slice(NODE_SCHEME.length) : specifier;

const mapSpecifierToBuiltInReach = (
  specifier: string,
): "reaches-machine" | "reaches-no-machine" => {
  const reaches = specifier.startsWith(NODE_SCHEME)
    ? MACHINE_BUILT_INS.has(mapSpecifierToModuleName(specifier)) ||
      MACHINE_SCHEME_ONLY_BUILT_INS.has(mapSpecifierToModuleName(specifier))
    : MACHINE_BUILT_INS.has(specifier);
  return reaches ? "reaches-machine" : "reaches-no-machine";
};

const mapSiteToReachingChecks = (request: {
  readonly site: MachineSite;
  readonly checks: readonly MachineCheck[];
  readonly mocked: ReadonlySet<string>;
}): readonly MachineCheck[] => {
  const { site } = request;
  if (site.kind === "global") return request.checks;
  if (request.mocked.has(mapSpecifierToModuleName(site.specifier))) return [];
  if (mapSpecifierToBuiltInReach(site.specifier) === "reaches-machine") return request.checks;
  return request.checks.filter(({ packages }) =>
    packages.some(
      (packageName) =>
        site.specifier === packageName || site.specifier.startsWith(`${packageName}/`),
    ),
  );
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
    ? mapSpecifierToModuleName(specifier.text)
    : undefined;
};

const createMachineChecks = (request: {
  readonly bindings: readonly CheckBinding[];
}): Result<readonly MachineCheck[], PieceFailure> =>
  gatheredOutcomes({
    outcomes: request.bindings.map((binding): Result<readonly MachineCheck[], PieceFailure> => {
      const settings = stringListCheckSettings({ binding, keys: ["machinePackages"] });
      if (settings.outcome === "failed") return settings;
      return {
        outcome: "ok",
        value: [{ binding, packages: settings.value.machinePackages }],
      };
    }),
  });

export const check: WalkerPiece = {
  createCheck: ({ bindings, repository, syntaxApi }) => {
    const settled = createMachineChecks({ bindings });
    if (settled.outcome === "failed") return settled;
    const checks = settled.value;
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          const testFiles = repository.testFiles;
          if (
            testFileEligibility({ file, testFiles }) === "skipped" ||
            mapTestFileToKind({ file, testFiles }) === "integration"
          )
            return { outcome: "ok", value: { kind: "skipped" } };
          return {
            outcome: "ok",
            value: {
              kind: "syntax",
              createObservers: ({ sourceFile, createAnchor }) => {
                const readDeclarations = sourceValueLookupOf({ syntaxApi, sourceFile });
                const sites: MachineSite[] = [];
                const mocked = new Set<string>();
                return {
                  readNode: ({ node }) => {
                    const mockedName = mapNodeToMockedModuleName({ syntaxApi, node });
                    if (mockedName !== undefined) mocked.add(mockedName);
                    const site = mapNodeToMachineSite({ syntaxApi, node, readDeclarations });
                    if (site !== undefined) sites.push(site);
                  },
                  readHits: () =>
                    sites.flatMap((site): readonly PieceHit[] => {
                      const anchor = createAnchor({ position: site.node.getStart(sourceFile) });
                      const snippet = joinSnippetLines(site.node.getText(sourceFile));
                      return mapSiteToReachingChecks({ site, checks, mocked }).map(
                        ({ binding }) => ({
                          check: binding.address,
                          anchor,
                          snippet,
                        }),
                      );
                    }),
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
