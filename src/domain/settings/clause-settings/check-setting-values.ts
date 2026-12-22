import { gatheredOutcomes, listedOutcome } from "../../gathered-outcomes.ts";
import type { Result } from "../../result.ts";
import type { CheckSettingKind } from "../../rule-set/authored-rule-set-types.ts";
import type { ReadonlyJsonValue } from "../json-values/json-value.ts";
import type { CheckSettingValueRefusal } from "./check-setting-refusal.ts";

export type SettingValueOfKind = {
  readonly "text-list": readonly string[];
  readonly "pattern-list": readonly RegExp[];
  readonly value: ReadonlyJsonValue;
};

export type CheckSettingValue = {
  readonly [Kind in CheckSettingKind]: {
    readonly kind: Kind;
    readonly value: SettingValueOfKind[Kind];
  };
}[CheckSettingKind];

export type CheckSettingValues = { readonly [key: string]: CheckSettingValue };

const VALUES_OF_KIND: {
  readonly [Kind in CheckSettingKind]: (
    setting: CheckSettingValue,
  ) => SettingValueOfKind[Kind] | undefined;
} = {
  "text-list": (setting) => (setting.kind === "text-list" ? setting.value : undefined),
  "pattern-list": (setting) => (setting.kind === "pattern-list" ? setting.value : undefined),
  value: (setting) => (setting.kind === "value" ? setting.value : undefined),
};

export const readCheckSettingValue = <Kind extends CheckSettingKind>(request: {
  readonly setting: CheckSettingValue;
  readonly kind: Kind;
}): SettingValueOfKind[Kind] | undefined => VALUES_OF_KIND[request.kind](request.setting);

const createTextList = (request: {
  readonly name: string;
  readonly value: ReadonlyJsonValue;
}): Result<readonly string[], CheckSettingValueRefusal> => {
  const entries: readonly ReadonlyJsonValue[] = Array.isArray(request.value) ? request.value : [];
  const texts = entries.filter(
    (entry): entry is string => typeof entry === "string" && entry.length > 0,
  );
  return Array.isArray(request.value) && texts.length === entries.length
    ? { outcome: "ok", value: texts }
    : { outcome: "failed", error: { kind: "not-a-text-list", setting: request.name } };
};

const createPattern = (request: {
  readonly name: string;
  readonly source: string;
}): Result<RegExp, CheckSettingValueRefusal> => {
  try {
    return { outcome: "ok", value: new RegExp(request.source) };
  } catch (thrown) {
    return {
      outcome: "failed",
      error: {
        kind: "not-a-pattern",
        setting: request.name,
        entry: request.source,
        engine: {
          kind: "parser-text",
          parser: "regular-expression",
          text: thrown instanceof Error ? thrown.message : String(thrown),
        },
      },
    };
  }
};

const createPatternList = (request: {
  readonly name: string;
  readonly value: ReadonlyJsonValue;
}): Result<readonly RegExp[], CheckSettingValueRefusal> => {
  const sources = createTextList(request);
  if (sources.outcome === "failed") return sources;
  return gatheredOutcomes({
    outcomes: sources.value.map((source) =>
      listedOutcome({ outcome: createPattern({ name: request.name, source }) }),
    ),
  });
};

export const createCheckSettingValue = (request: {
  readonly name: string;
  readonly kind: CheckSettingKind;
  readonly value: ReadonlyJsonValue;
}): Result<CheckSettingValue, CheckSettingValueRefusal> => {
  switch (request.kind) {
    case "text-list": {
      const texts = createTextList(request);
      return texts.outcome === "failed"
        ? texts
        : { outcome: "ok", value: { kind: "text-list", value: texts.value } };
    }
    case "pattern-list": {
      const patterns = createPatternList(request);
      return patterns.outcome === "failed"
        ? patterns
        : { outcome: "ok", value: { kind: "pattern-list", value: patterns.value } };
    }
    case "value":
      return { outcome: "ok", value: { kind: "value", value: request.value } };
  }
};
