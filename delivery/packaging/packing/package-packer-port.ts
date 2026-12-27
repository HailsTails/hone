import type { Result } from "../../../src/domain/result.ts";
import type { BuiltPackage } from "../building/package-build.ts";
import type { PackFailure } from "./packing-failure.ts";

export type PackedPackage = { readonly built: BuiltPackage; readonly tarball: string };

export type PackagePackerPort = {
  readonly pack: (request: {
    readonly packageRoot: string;
    readonly outputRoot: string;
    readonly packDestination: string;
  }) => Promise<Result<PackedPackage, PackFailure>>;
};
