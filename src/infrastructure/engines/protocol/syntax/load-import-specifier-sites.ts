import { z } from "zod";

import type {
  RunnerLocation,
  RunnerModuleOf,
} from "../../../../application/ports/engine/runner-location.ts";
import type {
  ImportSpecifierSite,
  LoadImportSpecifierSites,
  ReadImportSpecifierSites,
} from "../../../../application/ports/syntax/import-specifier-sites.ts";
import type { LoadFailure } from "../../../../domain/report/load-failure.ts";
import type { Result } from "../../../../domain/result.ts";
import {
  rejectedCall,
  type RunnerFailure,
  runnerInvalidOutput,
} from "../../../../domain/runner/runner-failure.ts";
import { runnerResultSchema } from "../runner-module/runner-result-schema.ts";
import type { DeepReadonly, Equal } from "../runner-module/type-equality.ts";

const MECHANISM = "walker";

const lineSchema = z.number().int().positive();

const offsetSchema = z.number().int().nonnegative();

const importSpecifierSiteSchema = z.discriminatedUnion("site", [
  z
    .object({
      site: z.literal("literal"),
      text: z.string(),
      start: offsetSchema,
      end: offsetSchema,
      line: lineSchema,
    })
    .readonly(),
  z.object({ site: z.literal("computed"), line: lineSchema }).readonly(),
]);

export const isImportSpecifierSiteSchemaEqual: Equal<
  DeepReadonly<z.output<typeof importSpecifierSiteSchema>>,
  ImportSpecifierSite
> = true;

const sitesSchema = z.array(importSpecifierSiteSchema).readonly();

const readSitesSchema = runnerResultSchema({
  value: z.function({ input: [z.unknown()], output: z.unknown() }),
});

const sitesModuleSchema = z.object({
  loadImportSpecifierSites: z.function({ input: [], output: z.unknown() }),
});

const runnerInvalid = (detail: string): Result<never, LoadFailure> => ({
  outcome: "failed",
  error: { kind: "runner-invalid", mechanism: MECHANISM, detail },
});

const runnerFailed = (failure: RunnerFailure): Result<never, LoadFailure> => ({
  outcome: "failed",
  error: { kind: "runner-failed", mechanism: MECHANISM, failure },
});

const createCheckedSitesReader =
  (read: (request: unknown) => unknown): ReadImportSpecifierSites =>
  (request) => {
    const sites = sitesSchema.safeParse(read(request));
    return sites.success
      ? { outcome: "ok", value: sites.data }
      : runnerFailed(runnerInvalidOutput({ detail: z.prettifyError(sites.error) }).error);
  };

const loadWalkerSites = async (ports: {
  readonly runnerModuleOf: RunnerModuleOf;
  readonly location: Omit<RunnerLocation, "mechanism">;
}): Promise<Result<ReadImportSpecifierSites, LoadFailure>> => {
  const loaded = await ports.runnerModuleOf({ ...ports.location, mechanism: MECHANISM });
  if (loaded.outcome === "failed") return runnerInvalid(loaded.error.detail);
  const module = sitesModuleSchema.safeParse(loaded.value);
  if (!module.success) return runnerInvalid(z.prettifyError(module.error));
  const readSites = readSitesSchema.safeParse(await module.data.loadImportSpecifierSites());
  if (!readSites.success) {
    return runnerFailed(runnerInvalidOutput({ detail: z.prettifyError(readSites.error) }).error);
  }
  return readSites.data.outcome === "failed"
    ? runnerFailed(readSites.data.error)
    : { outcome: "ok", value: createCheckedSitesReader(readSites.data.value) };
};

export const createImportSpecifierSitesLoader =
  (ports: {
    readonly runnerModuleOf: RunnerModuleOf;
    readonly location: Omit<RunnerLocation, "mechanism">;
  }): LoadImportSpecifierSites =>
  () =>
    loadWalkerSites(ports).catch((thrown: unknown) => runnerFailed(rejectedCall({ thrown }).error));
