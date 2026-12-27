import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { Result } from "../../../../../domain/result.ts";
import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import type { SyntaxApi, SyntaxNode } from "../toolchain/typescript-parse.ts";
import { readCheckSetting } from "./check-setting.ts";
import { builtInImportOf } from "./node-built-in-import.ts";
import { sourceValueLookupOf } from "./source-bindings.ts";
import { typeScriptSourceEligibility } from "./source-scope.ts";
import { joinSnippetLines } from "./source-snippet.ts";
import type { PieceHit, PreparedWalkerCheck, WalkerPiece } from "./walker-piece.ts";

type Party =
  | { readonly kind: "global"; readonly name: string }
  | {
      readonly kind: "member";
      readonly receiver: "process" | "console";
      readonly members: "all" | readonly string[];
    }
  | { readonly kind: "call"; readonly receiver: string; readonly members: readonly string[] }
  | { readonly kind: "global-call"; readonly names: readonly string[] };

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

const readMemberUse = (
  site: Site,
  party: Extract<Party, { kind: "member" }>,
): SyntaxNode | undefined => {
  const member = readMember(site);
  if (member === undefined) return undefined;
  const { receiver, name } = member;
  const { syntaxApi, declarationsOf } = site;
  if (!syntaxApi.isIdentifier(receiver) || receiver.text !== party.receiver) return undefined;
  if (party.members !== "all" && (name === undefined || !party.members.includes(name)))
    return undefined;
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
  }
};

type ActiveParty = { readonly party: Party; readonly bindings: readonly CheckBinding[] };

const createPreparedConfinement = ({
  active,
  syntaxApi,
}: {
  readonly active: readonly ActiveParty[];
  readonly syntaxApi: SyntaxApi;
}): PreparedWalkerCheck => ({
  createFileCheck: ({ file }) => {
    if (typeScriptSourceEligibility({ file }) === "skipped")
      return { outcome: "ok", value: { kind: "skipped" } };
    return {
      outcome: "ok",
      value: {
        kind: "syntax",
        createObservers: ({ sourceFile, createAnchor }) => {
          const hits: PieceHit[] = [];
          const declarationsOf = sourceValueLookupOf({ syntaxApi, sourceFile });
          return {
            readNode: ({ node }) => {
              const site = { syntaxApi, node, declarationsOf };
              active.forEach(({ party, bindings: reached }) => {
                if (reached.length === 0) return;
                const use = readUse(site, party);
                if (use === undefined) return;
                const anchor = createAnchor({ position: use.getStart(sourceFile) });
                const snippet = joinSnippetLines(use.getText(sourceFile));
                hits.push(...reached.map(({ address }) => ({ check: address, anchor, snippet })));
              });
            },
            readHits: () => hits,
          };
        },
      },
    };
  },
  readHits: () => ({ outcome: "ok", value: [] }),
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

    return { outcome: "ok", value: createPreparedConfinement({ active, syntaxApi }) };
  },
});

export const createConfinedGlobalCallCheck = (request: {
  readonly name: string;
  readonly setting: string;
}): WalkerPiece => ({
  createPreparedCheck: ({ bindings, syntaxApi }) => {
    const active = gatheredOutcomes({
      outcomes: bindings.map((binding): Result<readonly ActiveParty[], PieceFailure> => {
        const names = readCheckSetting({
          binding,
          name: request.setting,
          kind: "text-list",
        });
        if (names.outcome === "failed") return names;
        const party: Party = { kind: "global-call", names: [request.name, ...names.value] };
        return { outcome: "ok", value: [{ party, bindings: [binding] }] };
      }),
    });
    return active.outcome === "failed"
      ? active
      : { outcome: "ok", value: createPreparedConfinement({ active: active.value, syntaxApi }) };
  },
});
