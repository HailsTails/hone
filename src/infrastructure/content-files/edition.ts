import { z } from "zod";

import type { FieldPath, FieldRefused, TextForm } from "../../domain/report/field-refused.ts";
import { mapEditionsToOrderBreaks, isEdition } from "../../domain/rule-set/edition-reach.ts";
import type { ClauseEditions, Edition } from "../../domain/rule-set/edition-types.ts";
import type { Equal } from "../engines/protocol/runner-module/type-equality.ts";
import { createBrandedTextSchema } from "./branded-schema.ts";

export const editionSchema = createBrandedTextSchema({
  text: z.string().check(
    z.stringFormat<TextForm>("edition", isEdition, {
      error: "not an edition: a whole number from 1, written as text",
      abort: true,
    }),
  ),
  isBranded: isEdition,
  form: "edition",
});

export const FIRST_EDITION: Edition = editionSchema.parse("1");

export const clauseEditionsSchema = z
  .tuple([editionSchema], editionSchema)
  .default([FIRST_EDITION])
  .transform(([first, ...later]): ClauseEditions => ({
    declared: [first, ...later],
    default: first,
    latest: later.at(-1) ?? first,
  }));

export const mapEditionsToRefusedFields = (request: {
  readonly editions: ClauseEditions;
  readonly path: FieldPath;
}): readonly FieldRefused[] =>
  mapEditionsToOrderBreaks({ editions: request.editions.declared }).map(
    ({ index, previous }): FieldRefused => ({
      kind: "field-refused",
      path: [...request.path, index],
      refusal: { kind: "entry-out-of-order", previous },
    }),
  );

export const isEditionSchemaEqual: Equal<z.output<typeof editionSchema>, Edition> = true;
export const isClauseEditionsSchemaEqual: Equal<
  z.output<typeof clauseEditionsSchema>,
  ClauseEditions
> = true;
