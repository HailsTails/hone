import { z } from "zod";

import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { PackageLocationPort } from "../../../../node/modules/package-location-port.ts";
import { loadedPeer } from "../../../protocol/toolchain/toolchain-requirement.ts";
import {
  createTypescriptModuleLoader,
  TYPESCRIPT_REQUIREMENT,
} from "../../../protocol/toolchain/typescript-peer-requirement.ts";

type CompilerHost = Readonly<Record<string, unknown>>;

type ParseConfigFile = (
  ...request: readonly [
    path: string,
    overriding: Readonly<Record<string, never>>,
    host: CompilerHost,
  ]
) => unknown;

type ResolveReference = (reference: { readonly path: string }) => string;

const compilerModuleSchema = z.object({
  default: z.object({
    version: z.string(),
    sys: z.looseObject({}),
    getParsedCommandLineOfConfigFile: z.custom<ParseConfigFile>(
      (parse) => typeof parse === "function",
    ),
    resolveProjectReferencePath: z.custom<ResolveReference>(
      (resolve) => typeof resolve === "function",
    ),
  }),
});

type CompilerModule = z.output<typeof compilerModuleSchema>;

const parsedConfigSchema = z.object({
  fileNames: z.array(z.string()),
  projectReferences: z.array(z.object({ path: z.string() })).default([]),
});

export type Tsconfig = {
  readonly files: ReadonlySet<string>;
  readonly references: readonly string[];
};

export type ReadTsconfig = (request: { readonly path: string }) => Tsconfig | undefined;

const createReadTsconfig =
  (compiler: CompilerModule["default"]): ReadTsconfig =>
  ({ path }) => {
    const host = { ...compiler.sys, onUnRecoverableConfigFileDiagnostic: () => undefined };
    const parsed = parsedConfigSchema
      .optional()
      .parse(compiler.getParsedCommandLineOfConfigFile(path, {}, host));
    return parsed === undefined
      ? undefined
      : {
          files: new Set(parsed.fileNames),
          references: parsed.projectReferences.map(({ path: referenced }) =>
            compiler.resolveProjectReferencePath({ path: referenced }),
          ),
        };
  };

export const loadReadTsconfig = async (ports: {
  readonly location: PackageLocationPort;
  readonly modules: ModuleLoaderPort;
}): Promise<Result<ReadTsconfig, RunnerFailure>> => {
  const loaded = await loadedPeer({
    requirement: TYPESCRIPT_REQUIREMENT,
    location: ports.location,
    load: createTypescriptModuleLoader<CompilerModule>({
      locate: ports.location.locate,
      modules: ports.modules,
      schema: compilerModuleSchema,
    }),
    versionOf: (compiler) => compiler.default.version,
  });
  return loaded.outcome === "failed"
    ? loaded
    : { outcome: "ok", value: createReadTsconfig(loaded.value.default) };
};
