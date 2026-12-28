import { z } from "zod";

import { type EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { VERSION_ONE_ENGINE_IDS } from "../../../domain/rule-set/upgrade/version-one-identifiers.ts";

export const versionOneEngineIdSchema = z.union([
  z.enum(VERSION_ONE_ENGINE_IDS),
  z.literal("audit").transform((): EngineId => "walker"),
]);

export const versionOneEngineNameOf = (engine: EngineId): "audit" | Exclude<EngineId, "walker"> =>
  engine === "walker" ? "audit" : engine;
