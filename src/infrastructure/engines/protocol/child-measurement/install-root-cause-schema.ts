import { z } from "zod";

import type { InstallRootCause } from "../../../../domain/report/install-root-cause.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";

export const installRootCauseSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("entry-unresolved"), detail: z.string() }),
  z.strictObject({ kind: z.literal("root-not-absolute"), foldersAbove: z.number() }),
]);

export const isInstallRootCauseSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof installRootCauseSchema>>,
  InstallRootCause
> = true;
