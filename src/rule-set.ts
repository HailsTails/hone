import { readChains } from "./composition/chain-reading.ts";
import { createCatalogueStages } from "./composition/version-two-stages.ts";
import type {
  ChainReadingFailure,
  PublishedChain,
} from "./domain/language-layer/published-chain.ts";
import type { Result } from "./domain/result.ts";
import { createSettingsSources } from "./infrastructure/hone-config-file/settings-sources.ts";
import { createDefaultDirectoryPort } from "./infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "./infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "./infrastructure/node/path-port.ts";
import { mapChainFailureToReadingFailure } from "./infrastructure/printed-report/chains/chain-reading-failure.ts";

export type {
  AuthoredExample as Example,
  AuthoredExamples as Examples,
  AuthoredPieceDeclaration as PieceDeclaration,
  CheckExceptions,
  CheckSettingDeclaration,
  CheckSettingDeclarations,
  ImplementingCheck,
  PieceSettings,
} from "./domain/rule-set/authored-rule-set-types.ts";
export type {
  AuthoredPointed as Pointed,
  CaseItem,
  CheckItem,
  ExampleItem,
  RecipeItem,
  RecordKindItem,
  RecordKindName,
  SeenBy,
  Standing,
  SymptomItem,
} from "./domain/language-layer/authored-item-types.ts";
export type {
  PrincipleItem,
  ReviewLens,
  RuleItem,
} from "./domain/language-layer/lensed-item-types.ts";
export type { AnchorKind } from "./domain/finding/anchor.ts";
export type { JsonValue, ReadonlyJsonValue } from "./domain/settings/json-values/json-value.ts";
export type { EslintPieceSettings } from "./infrastructure/engines/protocol/plugin-settings/eslint-piece-settings-types.ts";
export type { RuleOptions } from "./infrastructure/engines/protocol/plugin-settings/eslint-piece-settings-types.ts";

export type { ChainUnheld } from "./domain/language-layer/chain-unheld.ts";
export type {
  PublishedCaseChain as CaseChain,
  PublishedChain as Chain,
  ChainNotRead,
  ChainReadingFailure,
  PublishedCheckChain as CheckChain,
  PublishedPrincipleChain as PrincipleChain,
  PublishedRuleChain as RuleChain,
  PublishedSymptomChain as SymptomChain,
} from "./domain/language-layer/published-chain.ts";

const PORTS = {
  fileText: createDefaultFileTextPort({}),
  path: createDefaultPathPort({}),
  directory: createDefaultDirectoryPort({}),
  settingsSourcesOf: createSettingsSources,
};

export const readRuleChains = (request: {
  readonly repo: string;
  readonly name: string;
}): Result<readonly PublishedChain[], ChainReadingFailure> => {
  const chains = readChains({
    path: PORTS.path,
    catalogueStagesOver: ({ locations }) => createCatalogueStages({ ports: PORTS, locations }),
    moduleUrl: import.meta.url,
    ...request,
  });
  return chains.outcome === "ok"
    ? chains
    : { outcome: "failed", error: mapChainFailureToReadingFailure({ failure: chains.error }) };
};
