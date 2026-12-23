import { z } from "zod";

import type { TeamConfigFault } from "../../../../domain/runner/team-config-fault.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { eslintTextSchema } from "../child-measurement/passed-on-text-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "./type-equality.ts";

export const teamConfigFaultSchema = z.discriminatedUnion("kind", [
  eslintTextSchema,
  z.strictObject({ kind: z.literal("root-config-missing"), settingsFile: z.string() }),
  z.strictObject({
    kind: z.literal("file-config-missing"),
    file: repoPathSchema,
    projectionFile: z.string(),
  }),
  z.strictObject({
    kind: z.literal("file-config-unlocated"),
    file: repoPathSchema,
    thrown: eslintTextSchema,
  }),
  z.strictObject({
    kind: z.literal("file-config-unloadable"),
    file: repoPathSchema,
    configFile: z.string(),
    thrown: eslintTextSchema,
  }),
  z.strictObject({
    kind: z.literal("folder-config-unloadable"),
    file: repoPathSchema,
    configFile: repoPathSchema,
    thrown: eslintTextSchema,
    folder: z.string(),
    settingsFile: z.string(),
  }),
]);

export const isTeamConfigFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof teamConfigFaultSchema>>,
  TeamConfigFault
> = true;
