import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { mapSpecifierToPackageListing } from "../../../../../domain/runner/package-listing.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import type { LayerRole } from "../../../../../domain/settings/conventions.ts";
import type {
  Identifier,
  SyntaxApi,
  SyntaxNode,
  SyntaxTree,
} from "../toolchain/typescript-parse.ts";
import { readCheckSetting } from "./check-setting.ts";
import { builtInImportOf, mapSpecifierToBareNodeName } from "./node-built-in-import.ts";
import { sourceValueLookupOf } from "./source-bindings.ts";
import { typeScriptSourceEligibility } from "./source-scope.ts";
import { joinSnippetLines } from "./source-snippet.ts";
import type { PieceHit, PreparedWalkerCheck, WalkerPiece } from "./walker-piece.ts";

type ConfinedMembers = "all" | readonly string[] | { readonly except: readonly string[] };

export type Party =
  | { readonly kind: "global"; readonly name: string }
  | {
      readonly kind: "member";
      readonly receiver: "process" | "console";
      readonly members: ConfinedMembers;
    }
  | { readonly kind: "call"; readonly receiver: string; readonly members: readonly string[] }
  | { readonly kind: "global-call"; readonly names: readonly string[] }
  | GlobalInvocation;

export type GlobalInvocation = {
  readonly kind: "global-invocation";
  readonly names: readonly string[];
  readonly receivers: readonly string[];
};

export type ListedBuiltIns = {
  readonly kind: "listed";
  readonly names: readonly string[];
  readonly schemeOnly: readonly string[];
};

export type ConfinedBuiltIns = { readonly kind: "node-scheme" } | ListedBuiltIns;

type Site = {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly declarationsOf: (node: SyntaxNode) => readonly SyntaxNode[];
};

const readMember = ({ syntaxApi, node }: Site) => {
  if (syntaxApi.isPropertyAccessExpression(node))
    return { receiver: node.expression, name: node.name.text };
  if (syntaxApi.isElementAccessExpression(node))
    return {
      receiver: node.expression,
      name: syntaxApi.isStringLiteralLike(node.argumentExpression)
        ? node.argumentExpression.text
        : undefined,
    };
  return undefined;
};

const readGlobal = (
  { syntaxApi, node, declarationsOf }: Site,
  name: string,
): SyntaxNode | undefined => {
  if (!syntaxApi.isIdentifier(node) || node.text !== name) return undefined;
  const parent = node.parent;
  if (
    syntaxApi.isTypeNode(parent) ||
    syntaxApi.isQualifiedName(parent) ||
    syntaxApi.isBindingElement(parent)
  )
    return undefined;
  if (
    syntaxApi.isJsxOpeningElement(parent) ||
    syntaxApi.isJsxSelfClosingElement(parent) ||
    syntaxApi.isJsxClosingElement(parent)
  )
    return undefined;
  if (syntaxApi.isImportSpecifier(parent) || syntaxApi.isExportSpecifier(parent)) return undefined;
  if ("label" in parent && parent.label === node) return undefined;
  if ("name" in parent && parent.name === node && !syntaxApi.isShorthandPropertyAssignment(parent))
    return undefined;
  return declarationsOf(node).length > 0 ? undefined : node;
};

export const mapMemberToConfinement = (request: {
  readonly receiver: string;
  readonly name: string | undefined;
  readonly party: { readonly receiver: string; readonly members: ConfinedMembers };
}): "confined" | "free" => {
  const { receiver, name, party } = request;
  const { members } = party;
  if (receiver !== party.receiver) return "free";
  if (members === "all") return "confined";
  if ("except" in members)
    return name !== undefined && members.except.includes(name) ? "free" : "confined";
  return name !== undefined && members.includes(name) ? "confined" : "free";
};

const readMemberUse = (
  site: Site,
  party: Extract<Party, { kind: "member" }>,
): SyntaxNode | undefined => {
  const member = readMember(site);
  if (member === undefined) return undefined;
  const { receiver, name } = member;
  const { syntaxApi, declarationsOf } = site;
  if (!syntaxApi.isIdentifier(receiver)) return undefined;
  if (mapMemberToConfinement({ receiver: receiver.text, name, party }) === "free") return undefined;
  if (declarationsOf(receiver).length === 0) return site.node;
  const imported = builtInImportOf({
    syntaxApi,
    declarationsOf,
    identifier: receiver,
    builtIn: party.receiver,
  });
  return imported === undefined || imported.kind === "named" ? undefined : site.node;
};

const readCryptoImport = ({ syntaxApi, node, declarationsOf }: Site) =>
  builtInImportOf({ syntaxApi, declarationsOf, identifier: node, builtIn: "crypto" });

const readCryptoReceiver = (site: Site): "module" | "namespace" | "webcrypto" | undefined => {
  const { syntaxApi, node, declarationsOf } = site;
  if (!syntaxApi.isIdentifier(node)) return readQualifiedCrypto(site);
  if (node.text === "crypto" && declarationsOf(node).length === 0) return "webcrypto";
  const imported = readCryptoImport(site);
  if (imported === undefined) return undefined;
  if (imported.kind !== "named") return imported.kind;
  return imported.name === "webcrypto" ? "webcrypto" : undefined;
};

const readQualifiedCrypto = (site: Site): "module" | "webcrypto" | undefined => {
  const { syntaxApi, declarationsOf } = site;
  const member = readMember(site);
  if (member === undefined) return undefined;
  const { receiver, name } = member;
  if (
    name === "crypto" &&
    syntaxApi.isIdentifier(receiver) &&
    (receiver.text === "globalThis" || receiver.text === "window") &&
    declarationsOf(receiver).length === 0
  )
    return "webcrypto";
  if (name !== "default" && name !== "webcrypto") return undefined;
  const owner = readCryptoReceiver({ ...site, node: receiver });
  if (name === "default") return owner === "namespace" ? "module" : undefined;
  return owner === "module" || owner === "namespace" ? "webcrypto" : undefined;
};

const readGlobalCall = (
  { syntaxApi, node, declarationsOf }: Site,
  names: readonly string[],
): SyntaxNode | undefined => {
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const callee = node.expression;
  return syntaxApi.isIdentifier(callee) &&
    names.includes(callee.text) &&
    declarationsOf(callee).length === 0
    ? callee
    : undefined;
};

const readCall = (site: Site, party: Extract<Party, { kind: "call" }>): SyntaxNode | undefined => {
  const { syntaxApi, node, declarationsOf } = site;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const callee = node.expression;
  if (syntaxApi.isIdentifier(callee)) {
    if (party.receiver !== "crypto") return undefined;
    const imported = readCryptoImport({ ...site, node: callee });
    return imported !== undefined &&
      imported.kind === "named" &&
      party.members.includes(imported.name)
      ? callee
      : undefined;
  }
  const member = readMember({ ...site, node: callee });
  if (member === undefined || member.name === undefined || !party.members.includes(member.name))
    return undefined;
  const { receiver } = member;
  if (party.receiver === "crypto")
    return readCryptoReceiver({ ...site, node: receiver }) === undefined ? undefined : callee;
  return syntaxApi.isIdentifier(receiver) &&
    receiver.text === party.receiver &&
    declarationsOf(receiver).length === 0
    ? callee
    : undefined;
};

export const readGlobalInvocation = (
  { syntaxApi, node, declarationsOf }: Site,
  party: GlobalInvocation,
): Identifier | undefined => {
  if (!syntaxApi.isCallExpression(node) && !syntaxApi.isNewExpression(node)) return undefined;
  const callee = node.expression;
  if (syntaxApi.isIdentifier(callee))
    return party.names.includes(callee.text) && declarationsOf(callee).length === 0
      ? callee
      : undefined;
  if (!syntaxApi.isPropertyAccessExpression(callee)) return undefined;
  const receiver = callee.expression;
  const { name } = callee;
  return syntaxApi.isIdentifier(name) &&
    party.names.includes(name.text) &&
    syntaxApi.isIdentifier(receiver) &&
    party.receivers.includes(receiver.text) &&
    declarationsOf(receiver).length === 0
    ? name
    : undefined;
};

const readUse = (site: Site, party: Party): SyntaxNode | undefined => {
  switch (party.kind) {
    case "global":
      return readGlobal(site, party.name);
    case "member":
      return readMemberUse(site, party);
    case "global-call":
      return readGlobalCall(site, party.names);
    case "call":
      return readCall(site, party);
    case "global-invocation":
      return readGlobalInvocation(site, party);
  }
};

type ActiveParty = { readonly party: Party; readonly bindings: readonly CheckBinding[] };

export type ConfinedModule = {
  readonly binding: CheckBinding;
  readonly packageNames: readonly string[];
  readonly reading: "from-on-its-line" | "every-form";
};

export const mapOutsideImportToBindings = (request: {
  readonly parties: readonly ConfinedModule[];
  readonly party: string;
  readonly role: LayerRole | undefined;
}): readonly CheckBinding[] =>
  request.parties
    .filter(
      ({ packageNames }) =>
        (request.role !== "adapters" && request.role !== "root") ||
        packageNames.some((name) => mapSpecifierToBareNodeName(name) === request.party),
    )
    .map(({ binding }) => binding);

const mapSpecifierToBuiltInConfinement = (request: {
  readonly builtIns: ConfinedBuiltIns;
  readonly specifier: string;
}): "confined" | "free" => {
  const { builtIns, specifier } = request;
  if (builtIns.kind === "node-scheme") return specifier.startsWith("node:") ? "confined" : "free";
  return builtIns.names.includes(mapSpecifierToBareNodeName(specifier)) ||
    builtIns.schemeOnly.includes(specifier)
    ? "confined"
    : "free";
};

export const mapSpecifierToParty = (request: {
  readonly builtIns: ListedBuiltIns;
  readonly specifier: string;
}): string => {
  const { builtIns, specifier } = request;
  return builtIns.schemeOnly.includes(specifier)
    ? specifier
    : mapSpecifierToBareNodeName(specifier);
};

export const mapSpecifierToConfinement = (request: {
  readonly parties: readonly ConfinedModule[];
  readonly reading: ConfinedModule["reading"];
  readonly builtIns: ConfinedBuiltIns;
  readonly specifier: string;
}) => {
  const { parties, reading, specifier } = request;
  return {
    packages: parties
      .filter(
        (party) =>
          (party.reading === "every-form" || reading === "from-on-its-line") &&
          mapSpecifierToPackageListing({ specifier, packageNames: party.packageNames }) ===
            "listed",
      )
      .map(({ binding }) => binding),
    stdlib:
      mapSpecifierToBuiltInConfinement(request) === "confined"
        ? parties.map(({ binding }) => binding)
        : [],
  };
};

type ConfiguredParty = { readonly binding: CheckBinding; readonly names: readonly string[] };

export type ReportConfinedUse = (use: {
  readonly bindings: readonly CheckBinding[];
  readonly position: number;
  readonly evidence: Pick<PieceHit, "snippet" | "specifics">;
}) => void;

export const readConfiguredParties = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly setting: string;
}) =>
  gatheredOutcomes({
    outcomes: request.bindings.map((binding): Result<readonly ConfiguredParty[], PieceFailure> => {
      const names = readCheckSetting({ binding, name: request.setting, kind: "text-list" });
      if (names.outcome === "failed") return names;
      return { outcome: "ok", value: [{ binding, names: names.value }] };
    }),
  });

const mapUseToHits = (use: {
  readonly bindings: readonly CheckBinding[];
  readonly anchor: PieceHit["anchor"];
  readonly evidence: Pick<PieceHit, "snippet" | "specifics">;
}): readonly PieceHit[] =>
  use.bindings.map(({ address }) => ({ check: address, anchor: use.anchor, ...use.evidence }));

type ConfinementReader<Active> =
  | {
      readonly kind: "syntax";
      readonly mapFileToParties: (file: string) => readonly Active[];
      readonly createReader: (source: {
        readonly file: RepoPath;
        readonly active: readonly Active[];
        readonly sourceFile: SyntaxTree;
        readonly report: ReportConfinedUse;
      }) => (request: { readonly node: SyntaxNode }) => void;
    }
  | {
      readonly kind: "code-lines";
      readonly sourceEligibility: (request: { readonly file: string }) => "eligible" | "excluded";
      readonly parties: readonly {
        readonly binding: CheckBinding;
        readonly patterns: readonly RegExp[];
      }[];
    };

export const createPreparedConfinement = <Active>(
  request: ConfinementReader<Active>,
): PreparedWalkerCheck => ({
  createFileCheck: ({ file }) => {
    if (request.kind === "code-lines") {
      if (request.sourceEligibility({ file }) === "excluded")
        return { outcome: "ok", value: { kind: "skipped" } };
      return {
        outcome: "ok",
        value: {
          kind: "code-lines",
          mapCodeLinesToHits: ({ codeLines }) =>
            codeLines.flatMap(({ code, source }, index) => {
              const bindings = request.parties
                .filter(({ patterns }) => patterns.some((pattern) => pattern.test(code)))
                .map(({ binding }) => binding);
              if (bindings.length === 0) return [];
              return mapUseToHits({
                bindings,
                anchor: { line: index + 1, column: 0 },
                evidence: { snippet: source.trim() },
              });
            }),
        },
      };
    }
    const active = request.mapFileToParties(file);
    if (active.length === 0) return { outcome: "ok", value: { kind: "skipped" } };
    return {
      outcome: "ok",
      value: {
        kind: "syntax",
        createObservers: ({ sourceFile, createAnchor }) => {
          const hits: PieceHit[] = [];
          return {
            readNode: request.createReader({
              file,
              active,
              sourceFile,
              report: ({ bindings, position, evidence }) => {
                const anchor = createAnchor({ position });
                hits.push(...mapUseToHits({ bindings, anchor, evidence }));
              },
            }),
            readHits: () => hits,
          };
        },
      },
    };
  },
  readHits: () => ({ outcome: "ok", value: [] }),
});

const createGlobalConfinement = (request: {
  readonly active: readonly ActiveParty[];
  readonly syntaxApi: SyntaxApi;
}): PreparedWalkerCheck =>
  createPreparedConfinement({
    kind: "syntax",
    mapFileToParties: (file) =>
      typeScriptSourceEligibility({ file }) === "skipped" ? [] : request.active,
    createReader: ({ active, sourceFile, report }) => {
      const { syntaxApi } = request;
      const declarationsOf = sourceValueLookupOf({ syntaxApi, sourceFile });
      return ({ node }) => {
        const site = { syntaxApi, node, declarationsOf };
        active.forEach(({ party, bindings: reached }) => {
          if (reached.length === 0) return;
          const use = readUse(site, party);
          if (use === undefined) return;
          const snippet = joinSnippetLines(use.getText(sourceFile));
          report({ bindings: reached, position: use.getStart(sourceFile), evidence: { snippet } });
        });
      };
    },
  });

export const createConfinementCheck = (
  parties: readonly (Party & { readonly introducedIn: WrittenEdition })[],
): WalkerPiece => ({
  createPreparedCheck: ({ bindings, syntaxApi }) => {
    const active = parties.map((party) => ({
      party,
      bindings: bindings.filter(
        ({ edition }) =>
          mapEditionToReach({ edition, introducedIn: party.introducedIn }) === "reached",
      ),
    }));

    return { outcome: "ok", value: createGlobalConfinement({ active, syntaxApi }) };
  },
});

export const createConfinedGlobalCallCheck = (request: {
  readonly name: string;
  readonly setting: string;
}): WalkerPiece => ({
  createPreparedCheck: ({ bindings, syntaxApi }) => {
    const configured = readConfiguredParties({ bindings, setting: request.setting });
    if (configured.outcome === "failed") return configured;
    const active = configured.value.map(({ binding, names }): ActiveParty => ({
      party: { kind: "global-call", names: [request.name, ...names] },
      bindings: [binding],
    }));
    return { outcome: "ok", value: createGlobalConfinement({ active, syntaxApi }) };
  },
});
