export type StrictnessOption = "strictNullChecks" | "noUncheckedIndexedAccess";

export type StrictnessOptions = readonly [StrictnessOption, ...StrictnessOption[]];
