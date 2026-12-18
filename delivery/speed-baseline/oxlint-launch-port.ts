import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { HoneCheckFailure } from "./hone-check-port.ts";

export type OxlintLaunchPort = {
  readonly count: (request: {
    readonly command: AbsolutePath;
    readonly repo: AbsolutePath;
    readonly baseRevision: string;
    readonly temporaryFolder: AbsolutePath;
  }) => Result<number, HoneCheckFailure>;
};
