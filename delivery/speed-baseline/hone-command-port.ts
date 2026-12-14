import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { CommandFailure } from "./command-failure.ts";

export type HoneCommandStep =
  | { readonly subcommand: "project" }
  | { readonly subcommand: "record-debt" | "prune-debt"; readonly baseRevision: string };

export type HoneCommandFailure = {
  readonly kind: "hone-command-failed";
  readonly subcommand: HoneCommandStep["subcommand"];
  readonly command: CommandFailure;
};

export type HoneCommandPort = {
  readonly run: (request: {
    readonly command: AbsolutePath;
    readonly repo: AbsolutePath;
    readonly step: HoneCommandStep;
  }) => Result<null, HoneCommandFailure>;
};
