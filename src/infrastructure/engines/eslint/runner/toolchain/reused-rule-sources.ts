import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { PackageLocationPort } from "../../../../node/modules/package-location-port.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT } from "../../../protocol/toolchain/eslint-peer-requirements.ts";
import {
  createUnavailablePeer,
  loadPeer,
  mapPeerFailureToRunnerFailure,
  type PeerFailure,
  type PeerState,
} from "../../../protocol/toolchain/toolchain-requirement.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type {
  ReusedRuleSources,
  ReusedRuleSourceState,
} from "../pieces/reused-rule-sources-port.ts";
import type { ReusedRulesPlugin } from "./reused-rules-plugin.ts";
import { createReusedRulePort } from "./reused-rules.ts";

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

type SourceRead = {
  readonly location: PackageLocationPort;
  readonly eslintRules: ReusedRulesPlugin;
  readonly typescriptEslintPlugin: ReusedRuleModules["typescriptEslintPlugin"];
};

type StateRead = Promise<Result<ReusedRuleSourceState, RunnerFailure>>;

const UNREAD: ReusedRuleSourceState = { state: "unread" };

const createReadState = (request: {
  readonly rules: Readonly<Record<string, unknown>>;
}): ReusedRuleSourceState => ({ state: "read", rules: new Map(Object.entries(request.rules)) });

type PeerStateReach = "source-unavailable" | "run-failed";

const PEER_STATE_REACH: Readonly<Record<PeerState["kind"], PeerStateReach>> = {
  "not-installed": "source-unavailable",
  "unsupported-version": "source-unavailable",
  unloadable: "run-failed",
};

const mapPeerFailureToSourceState = (
  failure: PeerFailure,
): Result<ReusedRuleSourceState, RunnerFailure> =>
  failure.kind === "peer-unavailable" &&
  PEER_STATE_REACH[failure.state.kind] === "source-unavailable"
    ? {
        outcome: "ok",
        value: {
          state: "unavailable",
          peers: [
            createUnavailablePeer({
              requirement: TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT,
              state: failure.state,
            }),
          ],
        },
      }
    : {
        outcome: "failed",
        error: mapPeerFailureToRunnerFailure({
          requirement: TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT,
          failure,
        }),
      };

const readTypescriptEslintState = (request: SourceRead): StateRead =>
  loadPeer({
    requirement: TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT,
    location: request.location,
    load: request.typescriptEslintPlugin,
    versionOf: (plugin) => plugin.default.meta.version,
  }).then((loaded) =>
    loaded.outcome === "ok"
      ? { outcome: "ok", value: createReadState({ rules: loaded.value.default.rules }) }
      : mapPeerFailureToSourceState(loaded.error),
  );

const SOURCE_READERS: Readonly<Record<ReusedRuleSource, (request: SourceRead) => StateRead>> = {
  eslint: (request) =>
    Promise.resolve({
      outcome: "ok",
      value: createReadState({ rules: request.eslintRules.rules }),
    }),
  "typescript-eslint": readTypescriptEslintState,
};

const readSourceState = (
  request: SourceRead & {
    readonly requested: ReadonlySet<ReusedRuleSource>;
    readonly source: ReusedRuleSource;
  },
): StateRead =>
  request.requested.has(request.source)
    ? SOURCE_READERS[request.source](request)
    : Promise.resolve({ outcome: "ok", value: UNREAD });

export const readReusedRuleSources = async (
  request: SourceRead & { readonly sources: readonly ReusedRuleSource[] },
): Promise<Result<ReusedRuleSources, RunnerFailure>> => {
  const requested = new Set(request.sources);
  const [eslint, typescriptEslint] = await Promise.all([
    readSourceState({ ...request, requested, source: "eslint" }),
    readSourceState({ ...request, requested, source: "typescript-eslint" }),
  ]);
  if (eslint.outcome === "failed") return eslint;
  if (typescriptEslint.outcome === "failed") return typescriptEslint;
  const states = { eslint: eslint.value, "typescript-eslint": typescriptEslint.value };
  return { outcome: "ok", value: { states, rules: createReusedRulePort(states) } };
};

export const readInstalledReusedRules = (modules: ReusedRuleModules): Promise<ReusedRulePort> =>
  Promise.all([modules.eslintRules(), modules.typescriptEslintPlugin()]).then(
    ([eslintRules, plugin]) =>
      createReusedRulePort({
        eslint: createReadState({ rules: eslintRules.rules }),
        "typescript-eslint": createReadState({ rules: plugin.default.rules }),
      }),
  );
