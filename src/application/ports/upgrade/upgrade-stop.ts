import type { LoadFailure } from "../../../domain/command-line/load-failure.ts";
import type { ProofRefusal } from "./proof-outcome.ts";
import type { VersionOneReadFailure } from "./version-one-read.ts";

export type UpgradeFailure = VersionOneReadFailure | ProofRefusal;

export type UpgradeStop =
  | { readonly stopped: "load-failed"; readonly failure: LoadFailure }
  | { readonly stopped: "refused"; readonly failure: UpgradeFailure };
