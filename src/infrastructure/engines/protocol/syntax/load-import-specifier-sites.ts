import { z } from "zod";

import type { ModuleExtension } from "../../../../application/ports/host/module-extension.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../application/ports/host/path-port.ts";
import type {
  ImportSpecifierSite,
  LoadImportSpecifierSites,
  ReadImportSpecifierSites,
} from "../../../../application/ports/syntax/import-specifier-sites.ts";
import type { LoadFailure } from "../../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import {
  rejectedCall,
  type RunnerFailure,
  runnerInvalidOutput,
} from "../../../../domain/runner/runner-failure.ts";
import { runnerModuleSegmentsOf } from "../../../node/modules/install-layout.ts";
import { runnerResultSchema } from "../runner-module/runner-result-schema.ts";
import type { DeepReadonly, Equal } from "../runner-module/type-equality.ts";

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

const readSitesSchema = runnerResultSchema({
  value: z.function({
    input: [z.unknown()],
    output: z.array(importSpecifierSiteSchema).readonly(),
  }),
});

const sitesModuleSchema = z.object({
  loadImportSpecifierSites: z.function({ input: [], output: z.unknown() }),
});

type SitesLocation = {
  readonly modules: ModuleLoaderPort;
  readonly path: Pick<PathPort, "join">;
  readonly installRoot: AbsolutePath;
  readonly moduleExtension: ModuleExtension;
};

const loadWalkerSites = async (
  options: SitesLocation,
): Promise<Result<ReadImportSpecifierSites, RunnerFailure>> => {
  const loaded = await options.modules.load({
    path: options.path.join({
      segments: runnerModuleSegmentsOf({ ...options, mechanism: "walker" }),
    }),
  });
  if (loaded.outcome === "failed") return runnerInvalidOutput({ detail: loaded.error.detail });
  const module = sitesModuleSchema.safeParse(loaded.value);
  if (!module.success) return runnerInvalidOutput({ detail: z.prettifyError(module.error) });
  const readSites = readSitesSchema.safeParse(await module.data.loadImportSpecifierSites());
  return readSites.success
    ? readSites.data
    : runnerInvalidOutput({ detail: z.prettifyError(readSites.error) });
};

const mapRunnerFailureToLoadFailure = (failure: RunnerFailure): Result<never, LoadFailure> => ({
  outcome: "failed",
  error: { kind: "runner-failed", mechanism: "walker", failure },
});

export const createImportSpecifierSitesLoader =
  (options: SitesLocation): LoadImportSpecifierSites =>
  () =>
    loadWalkerSites(options).then(
      (readSites) =>
        readSites.outcome === "failed" ? mapRunnerFailureToLoadFailure(readSites.error) : readSites,
      (thrown: unknown) => mapRunnerFailureToLoadFailure(rejectedCall({ thrown }).error),
    );
