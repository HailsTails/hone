import { z } from "zod";

import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { InstallForm } from "../../../../node/modules/install-layout.ts";
import { createDefaultPackageLocationPort } from "../../../../node/modules/package-location-port.ts";
import type { DeepReadonly, Equal } from "../../../protocol/runner-module/type-equality.ts";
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
import {
  loadInstalledTypescript,
  TYPESCRIPT_REQUIREMENT,
  type TypescriptVersionModule,
} from "../../../protocol/toolchain/typescript-peer-requirement.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import {
  createEslintOn,
  type EslintModule,
  type EslintToolchain,
  type TypescriptParser,
} from "./eslint-instance.ts";
import type { EslintMajorBoundary } from "./eslint-major-boundary.ts";
import { installedEslint } from "./installed-eslint.ts";
import type { ReusedRuleModules } from "./reused-rule-sources.ts";
import { createReusedRulePort } from "./reused-rules.ts";

export type EslintToolchainModules = ReusedRuleModules & {
  readonly eslint: () => Promise<EslintModule>;
  readonly typescriptParser: () => Promise<TypescriptParser>;
  readonly typescript: () => Promise<TypescriptVersionModule>;
};

export type EslintToolchainPeers = PeerToolchain<EslintToolchainModules>;

export const defaultEslintToolchainModules: EslintToolchainModules = {
  eslint: () => Promise.resolve(installedEslint),
  eslintRules: () => import("./reused-eslint-rules.ts").then((module) => module.reusedEslintRules),
  typescriptParser: () => import("@typescript-eslint/parser"),
  typescriptEslintPlugin: () => import("@typescript-eslint/eslint-plugin"),
  typescript: loadInstalledTypescript,
};

export const readInstalledReusedRules = (modules: ReusedRuleModules): Promise<ReusedRulePort> =>
  Promise.all([modules.eslintRules(), modules.typescriptEslintPlugin()]).then(
    ([eslintRules, typescriptEslintPlugin]) =>
      createReusedRulePort({
        eslint: { state: "read", rules: eslintRules.rules },
        "typescript-eslint": { state: "read", rules: typescriptEslintPlugin.default.rules },
      }),
  );

const boundaryModuleSchema = z.object({
  eslintBoundary: z.object({
    nearestLookup: z.object({ flags: z.array(z.string()) }),
    declarationText: z.string(),
    reportDataOf: z.custom<EslintMajorBoundary["reportDataOf"]>(
      (candidate) => typeof candidate === "function",
    ),
  }),
});

export const isBoundaryModuleSchemaEqual: Equal<
  DeepReadonly<z.output<typeof boundaryModuleSchema>["eslintBoundary"]>,
  EslintMajorBoundary
> = true;

const SUPPORTED_MAJORS: ReadonlySet<number> = new Set([9, 10]);

export const eslintBoundaryFor = async (request: {
  readonly version: string;
}): Promise<Result<EslintMajorBoundary, string>> => {
  const major = Number.parseInt(request.version, 10);
  if (!SUPPORTED_MAJORS.has(major)) {
    return { outcome: "failed", error: `no ESLint boundary exists for ESLint ${request.version}` };
  }
  const folder = `eslint-${major}`;
  const loaded: unknown = await import(`./${folder}/eslint-${major}-boundary.ts`);
  const boundary = boundaryModuleSchema.safeParse(loaded);
  return boundary.success
    ? { outcome: "ok", value: boundary.data.eslintBoundary }
    : {
        outcome: "failed",
        error: `the ESLint ${major} boundary is malformed: ${z.prettifyError(boundary.error)}`,
      };
};

export const installedEslintBoundary = (): Promise<Result<EslintMajorBoundary, string>> =>
  defaultEslintToolchainModules
    .eslint()
    .then((installed) => eslintBoundaryFor({ version: installed.ESLint.version }));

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

type LoadedParser =
  | { readonly outcome: "ok"; readonly value: TypescriptParser }
  | {
      readonly outcome: "failed";
      readonly error: RunnerFailure;
      readonly typescript: Result<null, RunnerFailure>;
    };

type FailedParser = Extract<LoadedParser, { readonly outcome: "failed" }>;

const mapParserToFailures = (request: {
  readonly parser: FailedParser;
}): readonly [RunnerFailure, ...RunnerFailure[]] => [
  request.parser.error,
  ...failureOf({ loaded: request.parser.typescript }),
];

const mapLoadedToToolchain = (request: {
  readonly eslint: Result<BoundEslint, RunnerFailure>;
  readonly typescriptParser: LoadedParser;
}): Result<EslintToolchain, RunnerFailure> => {
  const { eslint, typescriptParser } = request;
  if (eslint.outcome === "failed") {
    const parserFailures =
      typescriptParser.outcome === "failed"
        ? mapParserToFailures({ parser: typescriptParser })
        : [];
    return failedWith({ failures: [eslint.error, ...parserFailures] });
  }
  if (typescriptParser.outcome === "failed") {
    return failedWith({ failures: mapParserToFailures({ parser: typescriptParser }) });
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
  }).then((loaded): Promise<LoadedParser> =>
    loaded.outcome === "ok"
      ? Promise.resolve(loaded)
      : loadedPeer({
          requirement: TYPESCRIPT_REQUIREMENT,
          location: request.peers.location,
          load: request.peers.modules.typescript,
          versionOf: (typescript) => typescript.default.version,
        }).then((typescript) => ({
          ...loaded,
          typescript: typescript.outcome === "ok" ? { outcome: "ok", value: null } : typescript,
        })),
  );
  return Promise.all([eslint, typescriptParser]).then(([loadedEslint, loadedParser]) =>
    mapLoadedToToolchain({ eslint: loadedEslint, typescriptParser: loadedParser }),
  );
};
