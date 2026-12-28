import { z } from "zod";

import { moduleFileForm } from "../../../../../application/ports/host/module-extension.ts";
import type { TextForm } from "../../../../../domain/json-values/field-refused.ts";
import { isRepoPathText } from "../../../../../domain/repository/repo-path.ts";
import { TYPE_DIRECTIVES } from "./type-directives.ts";

export const walkerPieceSettingsSchema = z
  .object({
    module: z.stringFormat<TextForm>(
      "piece-module",
      (text) =>
        moduleFileForm({ text }) === "module-file" && isRepoPathText({ text }) === "repo-path",
    ),
    types: z.literal("read").optional(),
    escapingDirectives: z.array(z.enum(TYPE_DIRECTIVES)).readonly().optional(),
  })
  .readonly();

export type WalkerPieceSettings = z.infer<typeof walkerPieceSettingsSchema>;
