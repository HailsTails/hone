import type { EngineId } from "../rule-set/identifier-types.ts";
import type { BoundCheckHit, BoundCheckException } from "../runner/check-observations.ts";
import type { UnprojectedFolderReport } from "../runner/unprojected-folder.ts";

export type CheckFinding = BoundCheckHit & { readonly mechanism: EngineId };

export type NamedGovernedRun = {
  readonly mechanism: EngineId;
  readonly nativeExceptions: readonly BoundCheckException[];
  readonly unprojectedFolders: readonly UnprojectedFolderReport[];
  readonly coverableKinds: readonly BoundCheckException["kind"][];
};

export type AttributedCheckException = BoundCheckException & { readonly mechanism: EngineId };
