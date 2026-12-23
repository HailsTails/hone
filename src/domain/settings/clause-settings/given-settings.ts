import { gatheredOutcomes } from "../../gathered-outcomes.ts";
import type { Result } from "../../result.ts";
import type { ClauseSettingDeclaration } from "../../rule-set/authored-rule-set-types.ts";
import type { ClauseSettingValues } from "../../runner/runner-module-types.ts";
import { jsonKindOf, sameJsonValue } from "../json-values/json-kind.ts";
import type { ReadonlyJsonValue } from "../json-values/json-value.ts";
import type { GivenSettingRefusal } from "./check-setting-refusal.ts";

export type GivenSetting<Declaration> = {
  readonly setting: string;
  readonly given: ReadonlyJsonValue;
  readonly declaration: Declaration;
};

export const createDeclaredValue = (
  request: GivenSetting<Pick<ClauseSettingDeclaration, "default" | "choices">>,
): Result<ReadonlyJsonValue, GivenSettingRefusal> => {
  const { setting, given, declaration } = request;
  const expected = jsonKindOf({ value: declaration.default });
  if (jsonKindOf({ value: given }) !== expected) {
    return { outcome: "failed", error: { kind: "setting-of-another-kind", setting, expected } };
  }
  const { choices } = declaration;
  return choices === undefined ||
    choices.some((choice) => sameJsonValue({ left: choice, right: given }) === "same")
    ? { outcome: "ok", value: given }
    : { outcome: "failed", error: { kind: "setting-not-a-choice", setting, choices } };
};

export const createDeclaredSettings = <Declaration, Value, Refusal>(request: {
  readonly given: ClauseSettingValues;
  readonly declarations: Readonly<Record<string, Declaration>>;
  readonly createValue: (setting: GivenSetting<Declaration>) => Result<Value, Refusal>;
}): Result<Readonly<Record<string, Value>>, GivenSettingRefusal | Refusal> => {
  const { declarations } = request;
  const taken = Object.keys(declarations);
  if (taken.length === 0) {
    return { outcome: "failed", error: { kind: "settings-not-taken" } };
  }
  const settled = gatheredOutcomes({
    outcomes: Object.entries(request.given).map(
      ([setting, given]): Result<
        readonly (readonly [string, Value])[],
        GivenSettingRefusal | Refusal
      > => {
        const declaration = Object.hasOwn(declarations, setting)
          ? declarations[setting]
          : undefined;
        if (declaration === undefined) {
          return { outcome: "failed", error: { kind: "setting-not-taken", setting, taken } };
        }
        const created = request.createValue({ setting, given, declaration });
        return created.outcome === "failed"
          ? created
          : { outcome: "ok", value: [[setting, created.value]] };
      },
    ),
  });
  return settled.outcome === "failed"
    ? settled
    : { outcome: "ok", value: Object.fromEntries(settled.value) };
};
