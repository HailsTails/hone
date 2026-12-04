import type { Result } from "../../../src/domain/result.ts";
import type { PackageFile } from "./package-file.ts";
import type { PackagePlan } from "./package-plan.ts";

export type PackageSource = {
  readonly plan: PackagePlan;
  readonly developmentManifest: string;
  readonly lock: PackageFile;
  readonly copied: readonly PackageFile[];
};

export type PackageSourcePort = {
  readonly read: (request: { readonly packageRoot: string }) => Result<PackageSource, string>;
};
