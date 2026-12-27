import { gatheredOutcomes } from "../../gathered-outcomes.ts";
import type { Result } from "../../result.ts";
import type {
  CheckSettingKind,
  CheckSettingDeclaration,
  CheckSettingDeclarations,
} from "../../rule-set/authored-rule-set-types.ts";
import type { CheckSettingDeclarationRefusal } from "./check-setting-refusal.ts";
import {
  type CheckSettingValue,
  type CheckSettingValues,
  createCheckSettingValue,
} from "./check-setting-values.ts";

export type TypedSettingDeclaration = {
  readonly declared: CheckSettingDeclaration;
  readonly default: CheckSettingValue;
};

export type TypedSettingDeclarations = { readonly [key: string]: TypedSettingDeclaration };

const createTypedSettingDeclaration = (request: {
  readonly name: string;
  readonly declared: CheckSettingDeclaration;
  readonly implementationKind: CheckSettingKind | undefined;
}): Result<
  readonly (readonly [string, TypedSettingDeclaration])[],
  CheckSettingDeclarationRefusal
> => {
  const { name, declared, implementationKind } = request;
  if (
    declared.kind !== undefined &&
    implementationKind !== undefined &&
    declared.kind !== implementationKind
  ) {
    return {
      outcome: "failed",
      error: {
        kind: "kind-disagrees",
        setting: name,
        declared: declared.kind,
        implementation: implementationKind,
      },
    };
  }
  const kind = declared.kind ?? implementationKind ?? "value";
  if (kind !== "value" && declared.choices !== undefined) {
    return {
      outcome: "failed",
      error: { kind: "choices-on-a-list", setting: name, settingKind: kind },
    };
  }
  const defaultSetting = createCheckSettingValue({ name, kind, value: declared.default });
  if (defaultSetting.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "default-refused", refusal: defaultSetting.error },
    };
  }
  return {
    outcome: "ok",
    value: [[name, { declared, default: defaultSetting.value }]],
  };
};

export const createTypedSettingDeclarations = (request: {
  readonly declared: CheckSettingDeclarations;
  readonly implementation: CheckSettingDeclarations;
}): Result<TypedSettingDeclarations, CheckSettingDeclarationRefusal> => {
  const entries = gatheredOutcomes({
    outcomes: Object.entries(request.declared).map(([name, declared]) =>
      createTypedSettingDeclaration({
        name,
        declared,
        implementationKind: Object.hasOwn(request.implementation, name)
          ? request.implementation[name]?.kind
          : undefined,
      }),
    ),
  });
  return entries.outcome === "failed"
    ? entries
    : { outcome: "ok", value: Object.fromEntries(entries.value) };
};

export const mapTypedSettingDeclarationsToDeclared = (request: {
  readonly declarations: TypedSettingDeclarations;
}): CheckSettingDeclarations =>
  Object.fromEntries(
    Object.entries(request.declarations).map(([name, declaration]) => [name, declaration.declared]),
  );

export const createDefaultCheckSettings = (request: {
  readonly declarations: TypedSettingDeclarations;
}): CheckSettingValues =>
  Object.fromEntries(
    Object.entries(request.declarations).map(([name, declaration]) => [name, declaration.default]),
  );
