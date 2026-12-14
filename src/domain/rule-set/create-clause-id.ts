import type { Result } from "../result.ts";
import type { StaticClauseId } from "./clause-id-of.ts";
import type { ClauseId } from "./identifier-types.ts";
import { isClauseId } from "./identifiers.ts";

export type ClauseIdRefused = { readonly kind: "not-a-clause-id" };

export const createClauseId = <Text extends string>(
  text: StaticClauseId<Text>,
): Result<ClauseId, ClauseIdRefused> =>
  isClauseId(text)
    ? { outcome: "ok", value: text }
    : { outcome: "failed", error: { kind: "not-a-clause-id" } };
