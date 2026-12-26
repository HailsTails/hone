export type ConformanceSetupFailureKind =
  | "address-invalid"
  | "check-missing"
  | "file-invalid"
  | "rule-set-invalid"
  | "rule-set-unloadable"
  | "runner-unloadable"
  | "runner-refused";

export type ConformanceSetupFailure = {
  readonly kind: ConformanceSetupFailureKind;
  readonly detail: string;
};
