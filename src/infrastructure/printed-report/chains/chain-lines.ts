import type { ChainUnheld } from "../../../domain/language-layer/chain-unheld.ts";
import type { Chain } from "../../../domain/language-layer/rule-chain.ts";
import { type ChainLink, type ChainPages, mapChainToLinks } from "./chain-links.ts";

const JSON_INDENT = 2;

const mapLinkToLine = (request: { readonly link: ChainLink }): string =>
  [request.link.kind, request.link.name, request.link.page, request.link.title]
    .filter((part) => part !== undefined)
    .join(" ");

export const mapChainsToLines = (
  request: ChainPages & { readonly chains: readonly Chain[] },
): readonly string[] => {
  const [first, ...rest] = request.chains.map((chain) =>
    mapChainToLinks({ ...request, chain }).map((link) => mapLinkToLine({ link })),
  );
  return [...(first ?? []), ...rest.flatMap((lines) => ["", ...lines])];
};

export const mapChainsToJson = (
  request: ChainPages & { readonly name: string; readonly chains: readonly Chain[] },
): string =>
  JSON.stringify(
    {
      name: request.name,
      chains: request.chains.map((chain) => ({
        kind: chain.kind,
        links: mapChainToLinks({ ...request, chain }),
      })),
    },
    undefined,
    JSON_INDENT,
  );

export const mapChainUnheldToLine = (request: { readonly unheld: ChainUnheld }): string => {
  const { name, closest } = request.unheld;
  return closest.length === 0
    ? `no check, symptom, rule, case or principle is named ${name}, and no held name is close to it`
    : `no check, symptom, rule, case or principle is named ${name}; the closest held: ${closest.join(", ")}`;
};

export const mapChainUnheldToJson = (request: { readonly unheld: ChainUnheld }): string =>
  JSON.stringify(
    { name: request.unheld.name, closest: request.unheld.closest },
    undefined,
    JSON_INDENT,
  );
