import type { ReadonlyJsonValue } from "../../../../domain/settings/json-values/json-value.ts";

export const RULE_TYPED_BY_OPTIONS = "naming-convention";

export type TypeNeed = "needs-types" | "needs-no-types";

export const mapRuleOptionsToTypeNeed = (request: {
  readonly rule: string;
  readonly options: readonly ReadonlyJsonValue[];
}): TypeNeed =>
  request.rule === RULE_TYPED_BY_OPTIONS &&
  request.options.some(
    (option) => typeof option === "object" && option !== null && "types" in option,
  )
    ? "needs-types"
    : "needs-no-types";
