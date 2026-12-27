import { z } from "zod";

import type {
  GitFailedDetail,
  RepositoryFailure,
} from "../../../../domain/repository/repository-failure.ts";
import { FOLDER_SCOPED_KEYS } from "../../../../domain/settings/scoped-folders.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { gitFailureSchema } from "./git-failure-schema.ts";

const gitFailedDetailSchema = z.discriminatedUnion("kind", [
  gitFailureSchema,
  z.strictObject({ kind: z.literal("pushed-refs-unreadable") }),
  z.strictObject({ kind: z.literal("pushed-ref-not-checked-out"), ref: z.string() }),
  z.strictObject({ kind: z.literal("tracked-file-assumed-unchanged"), file: z.string() }),
  z.strictObject({ kind: z.literal("tracked-file-skipped"), file: z.string() }),
  z.strictObject({ kind: z.literal("tracked-files-changed") }),
  z.strictObject({ kind: z.literal("tracked-name-unheld"), name: z.string() }),
]);

export const repositoryFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("git-failed"), detail: gitFailedDetailSchema }),
  z.strictObject({
    kind: z.literal("config-root-untracked"),
    root: repoPathSchema,
    settingsFile: repoPathSchema,
  }),
  z.strictObject({
    kind: z.literal("convention-folder-untracked"),
    key: z.enum(FOLDER_SCOPED_KEYS),
    folder: repoPathSchema,
    settingsFile: repoPathSchema,
  }),
]);

export const isGitFailedDetailSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof gitFailedDetailSchema>>,
  GitFailedDetail
> = true;

export const isRepositoryFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof repositoryFailureSchema>>,
  RepositoryFailure
> = true;
