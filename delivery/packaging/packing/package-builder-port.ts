import type { Result } from "../../../src/domain/result.ts";
import type { BuiltPackage } from "../building/package-build.ts";

export type PackageBuilderPort = {
  readonly run: (request: {
    readonly packageRoot: string;
    readonly outputRoot: string;
  }) => Promise<Result<BuiltPackage, string>>;
};
