import type { Result } from "../result.ts";
import type { StaticDisciplineId } from "./discipline-id-of.ts";
import type { DisciplineId } from "./identifier-types.ts";
import { isDisciplineId } from "./identifiers.ts";

export type DisciplineIdRefused = { readonly kind: "not-a-discipline-id" };

export const createDisciplineId = <Text extends string>(
  text: StaticDisciplineId<Text>,
): Result<DisciplineId, DisciplineIdRefused> =>
  isDisciplineId(text)
    ? { outcome: "ok", value: text }
    : { outcome: "failed", error: { kind: "not-a-discipline-id" } };
