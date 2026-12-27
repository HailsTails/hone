import { z } from "zod";

export const clauseUndeclaredSchema = z.strictObject({
  kind: z.literal("clause-undeclared"),
  discipline: z.string(),
});
