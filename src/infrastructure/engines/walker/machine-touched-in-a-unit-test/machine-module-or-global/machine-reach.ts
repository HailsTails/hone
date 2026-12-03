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

const isTypeOnlyImport = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): boolean => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isImportDeclaration(node)) return false;
  const clause = node.importClause;
  if (clause === undefined) return false;
  if (clause.isTypeOnly) return true;
  const named = clause.namedBindings;
  return (
    clause.name === undefined &&
    named !== undefined &&
    syntaxApi.isNamedImports(named) &&
    named.elements.length > 0 &&
    named.elements.every((element) => element.isTypeOnly)
  );
};

const isModuleMockArgument = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): boolean =>
  mapNodeToModuleMock({ syntaxApi: request.syntaxApi, node: request.node.parent }) !== undefined;

const mapNodeToLoadedSpecifier = (request: SiteRequest): SyntaxNode | undefined => {
  const { syntaxApi, node, readDeclarations } = request;
  if (syntaxApi.isImportDeclaration(node))
    return isTypeOnlyImport(request) ? undefined : node.moduleSpecifier;
  if (syntaxApi.isImportEqualsDeclaration(node))
    return !node.isTypeOnly && syntaxApi.isExternalModuleReference(node.moduleReference)
      ? node.moduleReference.expression
      : undefined;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const callee = node.expression;
  const loads =
    (callee.kind === syntaxApi.SyntaxKind.ImportKeyword &&
      !isModuleMockArgument({ syntaxApi, node })) ||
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

const isMachineBuiltIn = (specifier: string): boolean => {
  if (specifier.startsWith(NODE_SCHEME)) {
    const name = specifier.slice(NODE_SCHEME.length);
    return MACHINE_BUILT_INS.has(name) || MACHINE_SCHEME_ONLY_BUILT_INS.has(name);
  }
  return MACHINE_BUILT_INS.has(specifier);
};

const isMachinePackage = (request: {
  readonly specifier: string;
  readonly packages: readonly string[];
}): boolean =>
  request.packages.some(
    (packageName) =>
      request.specifier === packageName || request.specifier.startsWith(`${packageName}/`),
  );

const mapSiteToReachingChecks = (request: {
  readonly site: MachineSite;
  readonly checks: readonly MachineCheck[];
  readonly mocked: ReadonlySet<string>;
}): readonly MachineCheck[] => {
  const { site } = request;
  if (site.kind === "global") return request.checks;
  if (request.mocked.has(mapSpecifierToModuleName(site.specifier))) return [];
  if (isMachineBuiltIn(site.specifier)) return request.checks;
  return request.checks.filter(({ packages }) =>
    isMachinePackage({ specifier: site.specifier, packages }),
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
  const [target] = mapNodeToModuleMock(request)?.arguments ?? [];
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
  prepare: ({ bindings, repository, syntaxApi }) => {
    const settled = createMachineChecks({ bindings });
    if (settled.outcome === "failed") return settled;
    const checks = settled.value;
    return {
      outcome: "ok",
      value: {
        prepareFile: ({ file }) => {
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
              begin: ({ sourceFile, anchorAt }) => {
                const readDeclarations = sourceValueLookupOf({ syntaxApi, sourceFile });
                const sites: MachineSite[] = [];
                const mocked = new Set<string>();
                return {
                  enter: ({ node }) => {
                    const mockedName = mapNodeToMockedModuleName({ syntaxApi, node });
                    if (mockedName !== undefined) mocked.add(mockedName);
                    const site = mapNodeToMachineSite({ syntaxApi, node, readDeclarations });
                    if (site !== undefined) sites.push(site);
                  },
                  finish: () =>
                    sites.flatMap((site): readonly PieceHit[] => {
                      const anchor = anchorAt({ position: site.node.getStart(sourceFile) });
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
        finish: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
