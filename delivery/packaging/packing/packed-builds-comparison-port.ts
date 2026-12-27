import type { Result } from "../../../src/domain/result.ts";
import type { PackedPackage } from "./package-packer-port.ts";
import type { ComparisonFailure } from "./packing-failure.ts";

export type PackedBuildsComparisonPort = {
  readonly run: (request: {
    readonly first: PackedPackage;
    readonly second: PackedPackage;
  }) => Result<string, ComparisonFailure>;
};
