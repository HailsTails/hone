import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT } from "../../../protocol/toolchain/eslint-peer-requirements.ts";
import type { ToolchainLoad } from "../../../protocol/toolchain/toolchain-load.ts";
import {
  gatheredPeerFailure,
  installedPeer,
  loadedPeer,
  type PeerToolchain,
  type ToolchainRequirement,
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

export const REUSED_SOURCE_REQUIREMENTS: Readonly<
  Record<ReusedRuleSource, readonly ToolchainRequirement[]>
> & { readonly "typescript-eslint": readonly [ToolchainRequirement] } = {
  eslint: [],
  "typescript-eslint": [TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT],
};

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
      requirement: REUSED_SOURCE_REQUIREMENTS["typescript-eslint"][0],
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

const readInstalledPeers = async (request: {
  readonly peers: PeerToolchain<ReusedRuleModules>;
  readonly sources: readonly ReusedRuleSource[];
}): Promise<Result<null, RunnerFailure>> => {
  const installed = await Promise.all(
    request.sources
      .flatMap((source) => REUSED_SOURCE_REQUIREMENTS[source])
      .map((requirement) => installedPeer({ requirement, location: request.peers.location })),
  );
  const [first, ...rest] = installed.flatMap((located) =>
    located.outcome === "failed" ? [located.error] : [],
  );
  return first === undefined
    ? { outcome: "ok", value: null }
    : { outcome: "failed", error: gatheredPeerFailure({ failures: [first, ...rest] }) };
};

export const createReusedRuleSourcesPort = (
  peers: PeerToolchain<ReusedRuleModules>,
): ReusedRuleSourcesPort => ({
  readPeers: ({ sources }) => readInstalledPeers({ peers, sources }),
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

export const createDeferredReusedRuleSourcesPort = (request: {
  readonly peers: ToolchainLoad<PeerToolchain<ReusedRuleModules>>;
}): ReusedRuleSourcesPort => {
  const port = request.peers.then((loaded): Result<ReusedRuleSourcesPort, RunnerFailure> =>
    loaded.outcome === "failed"
      ? loaded
      : { outcome: "ok", value: createReusedRuleSourcesPort(loaded.value) },
  );
  return {
    readPeers: (sources) =>
      port.then((created) =>
        created.outcome === "failed" ? created : created.value.readPeers(sources),
      ),
    read: (sources) =>
      port.then((created) =>
        created.outcome === "failed" ? created : created.value.read(sources),
      ),
  };
};
