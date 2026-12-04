import type { Result } from "../../../src/domain/result.ts";
import type { BuiltPackage } from "./built-package.ts";
import type { PackageFile } from "./package-file.ts";

export type PackageWriterPort = {
  readonly write: (request: {
    readonly outputRoot: string;
    readonly files: readonly PackageFile[];
  }) => Result<BuiltPackage, string>;
};
