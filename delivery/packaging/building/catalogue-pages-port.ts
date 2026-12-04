import type { Result } from "../../../src/domain/result.ts";
import type { PackageFile } from "./package-file.ts";

export type CataloguePagesPort = {
  readonly render: (request: {
    readonly packageRoot: string;
    readonly copied: readonly PackageFile[];
  }) => Result<readonly PackageFile[], string>;
};
