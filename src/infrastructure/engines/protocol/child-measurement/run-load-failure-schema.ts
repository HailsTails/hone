import { z } from "zod";

import type { RunLoadFailure } from "../../../../domain/report/run-load-failure.ts";
import { versionOneSelectionFailureSchema } from "../../../upgrade/child-measurement/version-one-selection-failure-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { baseRefusalSchema } from "./base-refusal-schema.ts";
import { catalogueFailureSchema } from "./catalogue-failure-schema.ts";
import { commandLineFailureSchema } from "./command-line-failure-schema.ts";
import { contentFileFailureSchema } from "./content-file-failure-schema.ts";
import { engineFailureSchema } from "./engine-failure-schema.ts";
import { measurementFaultSchema } from "./measurement-fault-schema.ts";
import { projectionFailureSchema } from "./projection-failure-schema.ts";
import { recordsFailureSchema } from "./records-failure-schema.ts";
import { repositoryFailureSchema } from "./repository-failure-schema.ts";
import { ruleSetsFailureSchema } from "./rule-sets-failure-schema.ts";
import { settingsRefusalSchema } from "./settings-refusal-schema.ts";

export const runLoadFailureSchema = z.discriminatedUnion("context", [
  z.strictObject({ context: z.literal("records"), failure: recordsFailureSchema }),
  z.strictObject({ context: z.literal("settings"), failure: settingsRefusalSchema }),
  z.strictObject({ context: z.literal("engines"), failure: engineFailureSchema }),
  z.strictObject({ context: z.literal("change"), failure: baseRefusalSchema }),
  z.strictObject({ context: z.literal("repository"), failure: repositoryFailureSchema }),
  z.strictObject({ context: z.literal("command-line"), failure: commandLineFailureSchema }),
  z.strictObject({ context: z.literal("files"), failure: contentFileFailureSchema }),
  z.strictObject({ context: z.literal("projection"), failure: projectionFailureSchema }),
  z.strictObject({ context: z.literal("measurement"), failure: measurementFaultSchema }),
  z.strictObject({ context: z.literal("rule-sets"), failure: ruleSetsFailureSchema }),
  z.strictObject({ context: z.literal("catalogue"), failure: catalogueFailureSchema }),
  z.strictObject({ context: z.literal("version-one"), failure: versionOneSelectionFailureSchema }),
]);

export const isRunLoadFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof runLoadFailureSchema>>,
  RunLoadFailure
> = true;
