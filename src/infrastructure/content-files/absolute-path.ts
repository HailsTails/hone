import { z } from "zod";

import type { TextForm } from "../../domain/report/field-refused.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../domain/repository/absolute-path.ts";
import type { Equal } from "../engines/protocol/runner-module/type-equality.ts";
import { createBrandedTextSchema } from "./branded-schema.ts";

export const absolutePathSchema = createBrandedTextSchema({
  text: z.string().check(
    z.stringFormat<TextForm>("absolute-path", isAbsolutePath, {
      error: "not an absolute path",
      abort: true,
    }),
  ),
  isBranded: isAbsolutePath,
  form: "absolute-path",
});

export const isAbsolutePathSchemaEqual: Equal<
  z.output<typeof absolutePathSchema>,
  AbsolutePath
> = true;
