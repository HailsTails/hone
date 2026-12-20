import { z } from "zod";

import type { NativeException } from "../../../../domain/runner/runner-result-types.ts";
import type { nativeExceptionKindSchema } from "./runner-result-schema.ts";
import type { Equal } from "./type-equality.ts";

export const runnerCallSchema = z.function({
  input: [z.unknown()],
  output: z.promise(z.unknown()),
});

export const isNativeKindEnumEqual: Equal<
  z.infer<typeof nativeExceptionKindSchema>,
  NativeException["kind"]
> = true;
