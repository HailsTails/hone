import { z } from "zod";

import type { ProgramStop } from "../../../../domain/runner/program-stop.ts";
import type { TsconfigRefusal } from "../../../../domain/runner/tsconfig-refusal.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import {
  oxlintTextSchema,
  typescriptTextSchema,
} from "../child-measurement/passed-on-text-schema.ts";
import {
  oxlintRunFailedSchema,
  oxlintSilentExitSchema,
} from "../runner-module/oxlint-fault-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";

export const tsconfigRefusalSchema = z.union([
  z.strictObject({ kind: z.literal("tsconfig-unparsed") }),
  typescriptTextSchema,
  oxlintTextSchema,
]);

export const programStopSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("typescript-threw"),
    tsconfig: repoPathSchema,
    thrown: typescriptTextSchema,
  }),
  z.strictObject({
    kind: z.literal("refused-elsewhere"),
    file: z.string(),
    refusal: oxlintTextSchema,
  }),
  oxlintRunFailedSchema,
  oxlintSilentExitSchema,
  z.strictObject({
    kind: z.literal("oxlint-said"),
    said: z.tuple([oxlintTextSchema], oxlintTextSchema).readonly(),
  }),
]);

export const isTsconfigRefusalSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof tsconfigRefusalSchema>>,
  TsconfigRefusal
> = true;

export const isProgramStopSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof programStopSchema>>,
  ProgramStop
> = true;
