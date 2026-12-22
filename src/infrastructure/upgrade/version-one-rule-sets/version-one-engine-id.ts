import { z } from "zod";

import {
  type EngineId,
  VERSION_ONE_ENGINE_IDS,
} from "../../../domain/rule-set/identifier-types.ts";

export const versionOneEngineIdSchema = z.union([
  z.enum(VERSION_ONE_ENGINE_IDS),
  z.literal("audit").transform((): EngineId => "walker"),
]);

export const versionOneEngineNameOf = (engine: EngineId): "audit" | "eslint" | "oxlint" =>
  engine === "walker" ? "audit" : engine;
