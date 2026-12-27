import { z } from "zod";

import type { CommandLineFailure } from "../../../../domain/command-line/command-line-failure.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { argumentProblemSchema } from "./argument-problem-schema.ts";
import { installRootCauseSchema } from "./install-root-cause-schema.ts";

export const commandLineFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("arguments-invalid"), problem: argumentProblemSchema }),
  z.strictObject({
    kind: z.literal("install-root-unresolvable"),
    url: z.string(),
    cause: installRootCauseSchema,
  }),
  z.strictObject({
    kind: z.literal("not-ready-yet"),
    what: z.strictObject({ thing: z.literal("command"), command: z.string() }),
    settingsFile: repoPathSchema,
  }),
  z.strictObject({ kind: z.literal("unexpected-error"), detail: z.string() }),
]);

export const isCommandLineFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof commandLineFailureSchema>>,
  CommandLineFailure
> = true;
