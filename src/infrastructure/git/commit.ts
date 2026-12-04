import { z } from "zod";

import type { Commit } from "../../domain/repository/commit-types.ts";
import { isCommit, NOT_A_COMMIT } from "../../domain/repository/commit.ts";
import { brandedTextSchema } from "../content-files/branded-schema.ts";
import type { Equal } from "../engines/protocol/runner-module/type-equality.ts";

export const commitSchema = brandedTextSchema({
  text: z.string(),
  isBranded: isCommit,
  refusal: NOT_A_COMMIT,
});

export const isCommitSchemaEqual: Equal<z.output<typeof commitSchema>, Commit> = true;
