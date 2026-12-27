import { z } from "zod";

import type { CheckNativeException } from "../../../../domain/runner/check-observations.ts";
import type { nativeExceptionKindSchema } from "./runner-result-schema.ts";
import type { Equal } from "./type-equality.ts";

export const runnerCallSchema = z.function({
  input: [z.unknown()],
  output: z.promise(z.unknown()),
});

export const isNativeKindEnumEqual: Equal<
  z.infer<typeof nativeExceptionKindSchema>,
  CheckNativeException["kind"]
> = true;
