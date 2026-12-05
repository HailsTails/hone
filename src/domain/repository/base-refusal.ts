import type { TargetRefusal } from "./target-refusal.ts";

export type LandingOutsideHistory = {
  readonly kind: "landing-outside-history";
  readonly revision: string;
};

export type BaseRefusal = TargetRefusal | LandingOutsideHistory;
