import * as installedTypescriptParser from "@typescript-eslint/parser";

import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { InstallForm } from "../../../../node/modules/install-layout.ts";
import { createDefaultPackageLocationPort } from "../../../../node/modules/package-location-port.ts";
import {
  ESLINT_REQUIREMENT,
  TYPESCRIPT_ESLINT_PARSER_REQUIREMENT,
} from "../../../protocol/toolchain/eslint-peer-requirements.ts";
import type { ToolchainLoad } from "../../../protocol/toolchain/toolchain-load.ts";
import {
  gatheredPeerFailure,
  loadedPeer,
  type PeerToolchain,
} from "../../../protocol/toolchain/toolchain-requirement.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import { eslintBoundaryFor } from "./eslint-boundary-load.ts";
import {
  createEslintOn,
  type EslintModule,
  type EslintToolchain,
  type TypescriptParser,
} from "./eslint-instance.ts";
import type { EslintMajorBoundary } from "./eslint-major-boundary.ts";
import { installedEslint } from "./installed-eslint.ts";
import { installedReusedRuleModules } from "./installed-reused-rules.ts";
import type { ReusedRuleModules } from "./reused-rule-sources.ts";
import { createReusedRulePort } from "./reused-rules.ts";

export type EslintToolchainModules = ReusedRuleModules & {
  readonly eslint: () => Promise<EslintModule>;
  readonly typescriptParser: () => Promise<TypescriptParser>;
};

export type EslintToolchainPeers = PeerToolchain<EslintToolchainModules>;

export const defaultEslintToolchainModules: EslintToolchainModules = {
  ...installedReusedRuleModules,
  eslint: () => Promise.resolve(installedEslint),
  typescriptParser: () => Promise.resolve(installedTypescriptParser),
};

export const readInstalledReusedRules = (modules: ReusedRuleModules): Promise<ReusedRulePort> =>
  Promise.all([modules.eslintRules(), modules.typescriptEslintPlugin()]).then(
    ([eslintRules, typescriptEslintPlugin]) =>
      createReusedRulePort({
        eslint: { state: "read", rules: eslintRules.rules },
        "typescript-eslint": { state: "read", rules: typescriptEslintPlugin.default.rules },
      }),
  );

export const defaultEslintToolchainPeers = (options: {
  readonly installRoot: string;
  readonly installForm: InstallForm;
}): EslintToolchainPeers => ({
  location: createDefaultPackageLocationPort(options),
  modules: defaultEslintToolchainModules,
});

const failureOf = <Loaded>(request: {
  readonly loaded: Result<Loaded, RunnerFailure>;
}): readonly RunnerFailure[] => (request.loaded.outcome === "failed" ? [request.loaded.error] : []);

const failedWith = (request: {
  readonly failures: readonly [RunnerFailure, ...RunnerFailure[]];
}): Result<never, RunnerFailure> => ({
  outcome: "failed",
  error: gatheredPeerFailure({ failures: request.failures }),
});

type BoundEslint = {
  readonly module: EslintModule;
  readonly boundary: EslintMajorBoundary;
};

const boundEslintOf = async (request: {
  readonly loaded: Result<EslintModule, RunnerFailure>;
}): Promise<Result<BoundEslint, RunnerFailure>> => {
  if (request.loaded.outcome === "failed") {
    return request.loaded;
  }
  const module = request.loaded.value;
  const boundary = await eslintBoundaryFor({ version: module.ESLint.version });
  return boundary.outcome === "ok"
    ? {
        outcome: "ok",
        value: { module, boundary: boundary.value },
      }
    : { outcome: "failed", error: { kind: "tool-failed", detail: boundary.error } };
};

const mapLoadedToToolchain = (request: {
  readonly eslint: Result<BoundEslint, RunnerFailure>;
  readonly typescriptParser: Result<TypescriptParser, RunnerFailure>;
}): Result<EslintToolchain, RunnerFailure> => {
  const { eslint, typescriptParser } = request;
  if (eslint.outcome === "failed") {
    return failedWith({ failures: [eslint.error, ...failureOf({ loaded: typescriptParser })] });
  }
  if (typescriptParser.outcome === "failed") {
    return failedWith({ failures: [typescriptParser.error] });
  }
  return {
    outcome: "ok",
    value: {
      eslintVersion: eslint.value.module.ESLint.version,
      boundary: eslint.value.boundary,
      createEslint: createEslintOn({
        eslintClass: eslint.value.module.ESLint,
        boundary: eslint.value.boundary,
      }),
      typescriptParser: typescriptParser.value,
    },
  };
};

export const loadEslintToolchain = (request: {
  readonly peers: EslintToolchainPeers;
}): ToolchainLoad<EslintToolchain> => {
  const eslint = loadedPeer({
    requirement: ESLINT_REQUIREMENT,
    location: request.peers.location,
    load: request.peers.modules.eslint,
    versionOf: (module) => module.ESLint.version,
  }).then((loaded) => boundEslintOf({ loaded }));
  const typescriptParser = loadedPeer({
    requirement: TYPESCRIPT_ESLINT_PARSER_REQUIREMENT,
    location: request.peers.location,
    load: request.peers.modules.typescriptParser,
    versionOf: (parser) => parser.version,
  });
  return Promise.all([eslint, typescriptParser]).then(([loadedEslint, loadedParser]) =>
    mapLoadedToToolchain({ eslint: loadedEslint, typescriptParser: loadedParser }),
  );
};
