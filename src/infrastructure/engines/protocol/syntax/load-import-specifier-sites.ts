import { z } from "zod";

import type {
  RunnerLocation,
  RunnerModuleOf,
} from "../../../../application/ports/engine/runner-location.ts";
import type {
  LoadImportSpecifierSites,
  ReadImportSpecifierSites,
} from "../../../../application/ports/syntax/import-specifier-sites.ts";
import type { EngineId } from "../../../../domain/rule-set/identifier-types.ts";
import { createInvalidOutputFailure } from "../../../../domain/runner/runner-failure.ts";
import type { ImportSpecifierSite } from "../../../../domain/runner/written-import-types.ts";
import { readDocumentFields } from "../../../content-files/document-fields.ts";
import {
  createRunnerFailed,
  loadRunnerModule,
  runRunnerCall,
} from "../runner-module/runner-outcome.ts";
import { createRunnerCallResultSchema } from "../runner-module/runner-result-schema.ts";
import type { DeepReadonly, Equal } from "../runner-module/type-equality.ts";

const lineSchema = z.number().int().min(1);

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
  z.object({ site: z.literal("computed"), text: z.string(), line: lineSchema }).readonly(),
]);

export const isImportSpecifierSiteSchemaEqual: Equal<
  DeepReadonly<z.output<typeof importSpecifierSiteSchema>>,
  ImportSpecifierSite
> = true;

const sitesSchema = z.array(importSpecifierSiteSchema).readonly();

const readSitesSchema = createRunnerCallResultSchema({
  value: z.function({ input: [z.unknown()], output: z.unknown() }),
});

const sitesModuleSchema = z.object({
  loadImportSpecifierSites: z.function({ input: [], output: z.unknown() }),
});

const createCheckedSitesReader =
  (request: {
    readonly mechanism: EngineId;
    readonly read: (request: unknown) => unknown;
  }): ReadImportSpecifierSites =>
  (sitesRequest) => {
    const sites = readDocumentFields({ schema: sitesSchema, document: request.read(sitesRequest) });
    if (sites.outcome === "ok") return sites;
    const failure = createInvalidOutputFailure({
      fault: { kind: "output-refused", fields: sites.error },
    });
    return createRunnerFailed({ mechanism: request.mechanism, failures: [failure.error] });
  };

export const createImportSpecifierSitesLoader =
  (ports: {
    readonly runnerModuleOf: RunnerModuleOf;
    readonly location: RunnerLocation;
  }): LoadImportSpecifierSites =>
  async () => {
    const { mechanism } = ports.location;
    const module = await loadRunnerModule({ ...ports, schema: sitesModuleSchema });
    if (module.outcome === "failed") return module;
    const read = await runRunnerCall({
      mechanism,
      call: module.value.loadImportSpecifierSites,
      schema: readSitesSchema,
    });
    return read.outcome === "failed"
      ? read
      : { outcome: "ok", value: createCheckedSitesReader({ mechanism, read: read.value }) };
  };
