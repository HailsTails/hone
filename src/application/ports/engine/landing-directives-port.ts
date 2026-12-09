import type {
  LandingEscape,
  LandingPair,
} from "../../../domain/records/answering/landing-escapes.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type { EngineCheck } from "./engine-run.ts";

export type LandingDirectivesRequest = {
  readonly pairs: readonly LandingPair[];
  readonly bindings: readonly CheckBinding[];
  readonly checks: readonly EngineCheck[];
};

export type LandingDirectivesPort = {
  readonly read: (
    request: LandingDirectivesRequest & {
      readonly repoRoot: AbsolutePath;
      readonly commit: Commit;
    },
  ) => Promise<readonly LandingEscape[]>;
};
