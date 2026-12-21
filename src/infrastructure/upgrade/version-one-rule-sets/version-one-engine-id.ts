import { z } from "zod";

import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { engineIdSchema } from "../../hone-config-file/identifiers.ts";

export const versionOneEngineIdSchema = z.union([
  engineIdSchema.exclude(["oxlint"]),
  z.literal("audit").transform((): EngineId => "walker"),
]);

export const versionOneEngineNameOf = (engine: EngineId): "audit" | "eslint" | "oxlint" =>
  engine === "walker" ? "audit" : engine;
