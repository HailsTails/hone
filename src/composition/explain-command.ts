import type { ExplainArguments } from "../application/ports/command/command-arguments.ts";
import type { RepositoryLocated } from "../application/ports/command/repository-located.ts";
import { type CatalogueChains, readCatalogueChains } from "../application/run/catalogue-chains.ts";
import { parseExplainArguments } from "../infrastructure/command-line/arguments/command-arguments.ts";
import type { CommandOutcome } from "../infrastructure/command-line/outcomes/command-outcome.ts";
import {
  mapChainsToJson,
  mapChainsToLines,
  mapChainUnheldToJson,
  mapChainUnheldToLine,
} from "../infrastructure/printed-report/chains/chain-lines.ts";
import type { ChainPages } from "../infrastructure/printed-report/chains/chain-links.ts";
import { createReportPages } from "./check-command.ts";
import { createCommandRunFailure, loadFailed, type ToolCommand } from "./composed-command.ts";
import { createRepositoryLocated, mapLocatedToLocations } from "./version-two-repository.ts";
import { type CataloguePorts, createCatalogueStages } from "./version-two-stages.ts";

type Explained = CatalogueChains & { readonly located: RepositoryLocated };

const UNHELD_CODE = 1;

const mapLinesToText = (request: { readonly lines: readonly string[] }): string =>
  request.lines.map((line) => `${line}\n`).join("");

const mapExplainedToOutcome = (
  request: ChainPages & { readonly parsed: ExplainArguments; readonly explained: Explained },
): CommandOutcome => {
  const { chains } = request.explained;
  const { printed, name } = request.parsed;
  if (chains.outcome === "failed") {
    return {
      code: UNHELD_CODE,
      text:
        printed === "json"
          ? `${mapChainUnheldToJson({ unheld: chains.error })}\n`
          : mapLinesToText({ lines: [mapChainUnheldToLine({ unheld: chains.error })] }),
    };
  }
  return {
    code: 0,
    text:
      printed === "json"
        ? `${mapChainsToJson({ ...request, name, chains: chains.value })}\n`
        : mapLinesToText({ lines: mapChainsToLines({ ...request, chains: chains.value }) }),
  };
};

export const EXPLAIN: ToolCommand<ExplainArguments, Explained, CataloguePorts> = {
  parse: parseExplainArguments,
  run: ({ command, ports, parsed }) => {
    const located = createRepositoryLocated({
      path: ports.path,
      moduleUrl: command.moduleUrl,
      repo: parsed.repo,
      entry: "command",
    });
    if (located.outcome === "failed") {
      return Promise.resolve(loadFailed({ failure: located.error }));
    }
    const read = readCatalogueChains({
      stages: createCatalogueStages({
        ports,
        locations: mapLocatedToLocations({ located: located.value, moduleUrl: command.moduleUrl }),
      }),
      name: parsed.name,
    });
    return Promise.resolve(
      read.outcome === "failed"
        ? createCommandRunFailure({ failure: read.error })
        : { outcome: "ok", value: { ...read.value, located: located.value } },
    );
  },
  print: ({ ports, parsed, produced }) =>
    mapExplainedToOutcome({
      ...createReportPages({ ports, located: produced.located }),
      content: produced.content,
      parsed,
      explained: produced,
    }),
};
