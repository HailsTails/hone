import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT } from "../../../protocol/toolchain/eslint-peer-requirements.ts";
import {
  loadedPeer,
  type PeerToolchain,
} from "../../../protocol/toolchain/toolchain-requirement.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import type { ReusedRulesPlugin } from "./reused-rules-plugin.ts";
import { createReusedRulePort, type ReusedRuleSourceState } from "./reused-rules.ts";

export type TypescriptEslintPluginModule = {
  readonly default: {
    readonly meta: { readonly version: string };
    readonly rules: Readonly<Record<string, unknown>>;
  };
};

export type ReusedRuleModules = {
  readonly eslintRules: () => Promise<ReusedRulesPlugin>;
  readonly typescriptEslintPlugin: () => Promise<TypescriptEslintPluginModule>;
};

type SourceRead = Promise<Result<ReusedRuleSourceState, RunnerFailure>>;

const UNREAD: ReusedRuleSourceState = { state: "unread" };

const createReadState = (request: {
  readonly rules: Readonly<Record<string, unknown>>;
}): ReusedRuleSourceState => ({ state: "read", rules: new Map(Object.entries(request.rules)) });

const SOURCE_READERS: Readonly<
  Record<ReusedRuleSource, (peers: PeerToolchain<ReusedRuleModules>) => SourceRead>
> = {
  eslint: (peers) =>
    peers.modules
      .eslintRules()
      .then((plugin) => ({ outcome: "ok", value: createReadState({ rules: plugin.rules }) })),
  "typescript-eslint": (peers) =>
    loadedPeer({
      requirement: TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT,
      location: peers.location,
      load: peers.modules.typescriptEslintPlugin,
      versionOf: (plugin) => plugin.default.meta.version,
    }).then((loaded) =>
      loaded.outcome === "ok"
        ? { outcome: "ok", value: createReadState({ rules: loaded.value.default.rules }) }
        : loaded,
    ),
};

const readSource = (request: {
  readonly peers: PeerToolchain<ReusedRuleModules>;
  readonly requested: ReadonlySet<ReusedRuleSource>;
  readonly source: ReusedRuleSource;
}): SourceRead =>
  request.requested.has(request.source)
    ? SOURCE_READERS[request.source](request.peers)
    : Promise.resolve({ outcome: "ok", value: UNREAD });

export const createReusedRuleSourcesPort = (
  peers: PeerToolchain<ReusedRuleModules>,
): ReusedRuleSourcesPort => ({
  read: async ({ sources }) => {
    const requested = new Set(sources);
    const [eslint, typescriptEslint] = await Promise.all([
      readSource({ peers, requested, source: "eslint" }),
      readSource({ peers, requested, source: "typescript-eslint" }),
    ]);
    if (eslint.outcome === "failed") return eslint;
    if (typescriptEslint.outcome === "failed") return typescriptEslint;
    return {
      outcome: "ok",
      value: createReusedRulePort({
        eslint: eslint.value,
        "typescript-eslint": typescriptEslint.value,
      }),
    };
  },
});
