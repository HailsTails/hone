import { z } from "zod";

import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import type { Result } from "../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import type { StrictnessOption } from "../../../../domain/runner/strictness.ts";
import type { PackageLocationPort } from "../../../node/modules/package-location-port.ts";
import { readStrictFamilyOption } from "./strict-family.ts";
import { loadedPeer } from "./toolchain-requirement.ts";
import {
  createTypescriptModuleLoader,
  TYPESCRIPT_REQUIREMENT,
} from "./typescript-peer-requirement.ts";

type CompilerHost = Readonly<Record<string, unknown>>;

type ParseConfigFile = (
  ...request: readonly [
    path: string,
    overriding: Readonly<Record<string, never>>,
    host: CompilerHost,
  ]
) => unknown;

type ReadStrictOption = (
  ...request: readonly [options: Readonly<Record<string, unknown>>, option: string]
) => unknown;

type ResolveReference = (reference: { readonly path: string }) => string;

const compilerSchema = z.object({
  version: z.string(),
  sys: z.looseObject({}),
  getParsedCommandLineOfConfigFile: z.custom<ParseConfigFile>(
    (parse) => typeof parse === "function",
  ),
  resolveProjectReferencePath: z.custom<ResolveReference>(
    (resolve) => typeof resolve === "function",
  ),
  getStrictOptionValue: z.custom<ReadStrictOption>((read) => typeof read === "function").optional(),
});

type Compiler = z.output<typeof compilerSchema>;

const compilerModuleSchema = z.object({ default: compilerSchema });

type CompilerModule = z.output<typeof compilerModuleSchema>;

const parsedConfigSchema = z.object({
  fileNames: z.array(z.string()),
  options: z.object({
    strict: z.boolean().optional(),
    strictNullChecks: z.boolean().optional(),
    noUncheckedIndexedAccess: z.boolean().default(false),
  }),
  projectReferences: z.array(z.object({ path: z.string() })).default([]),
});

export type Tsconfig = {
  readonly files: ReadonlySet<string>;
  readonly references: readonly string[];
  readonly optionsOff: readonly StrictnessOption[];
};

export type ReadTsconfig = (request: { readonly path: string }) => Tsconfig | undefined;

const listOptionsOff = (request: {
  readonly compiler: CompilerModule["default"];
  readonly options: z.output<typeof parsedConfigSchema>["options"];
}): readonly StrictnessOption[] => {
  const nullChecks = readStrictFamilyOption({ ...request, option: "strictNullChecks" });
  return [
    ...(nullChecks === "on" ? [] : (["strictNullChecks"] as const)),
    ...(request.options.noUncheckedIndexedAccess ? [] : (["noUncheckedIndexedAccess"] as const)),
  ];
};

const createReadTsconfig =
  (compiler: Compiler): ReadTsconfig =>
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
          optionsOff: listOptionsOff({ compiler, options: parsed.options }),
        };
  };

export const mapCompilerToReadTsconfig = (compiler: unknown): ReadTsconfig =>
  createReadTsconfig(compilerSchema.parse(compiler));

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
