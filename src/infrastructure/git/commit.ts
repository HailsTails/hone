import { z } from "zod";

import type { TextForm } from "../../domain/json-values/field-refused.ts";
import type { Commit } from "../../domain/repository/commit-types.ts";
import { isCommit, NOT_A_COMMIT } from "../../domain/repository/commit.ts";
import { createBrandedTextSchema } from "../content-files/branded-schema.ts";
import type { Equal } from "../engines/protocol/runner-module/type-equality.ts";

export const commitSchema = createBrandedTextSchema({
  text: z
    .string()
    .check(z.stringFormat<TextForm>("commit", isCommit, { error: NOT_A_COMMIT, abort: true })),
  isBranded: isCommit,
  form: "commit",
});

export const isCommitSchemaEqual: Equal<z.output<typeof commitSchema>, Commit> = true;
