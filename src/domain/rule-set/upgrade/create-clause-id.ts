import type { Result } from "../../result.ts";
import type { StaticName } from "../name-grammar-types.ts";
import type { ClauseId } from "./version-one-identifier-types.ts";
import { isClauseId } from "./version-one-identifiers.ts";

export type StaticClauseId<Text extends string> = StaticName<Text>;

export type ClauseIdRefused = { readonly kind: "not-a-clause-id" };

export const createClauseId = <Text extends string>(
  text: StaticClauseId<Text>,
): Result<ClauseId, ClauseIdRefused> =>
  isClauseId(text)
    ? { outcome: "ok", value: text }
    : { outcome: "failed", error: { kind: "not-a-clause-id" } };
