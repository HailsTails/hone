import type { Result } from "../../../src/domain/result.ts";
import type { PackFailure } from "./packing-failure.ts";

export type TarballPackerPort = {
  readonly pack: (request: {
    readonly packageRoot: string;
    readonly workRoot: string;
  }) => Promise<Result<string, PackFailure>>;
};
