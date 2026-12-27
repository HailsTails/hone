import type { FileReadFailure } from "../../../domain/content-files/content-file-failure.ts";
import type { CheckNames } from "../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type { SourceCase } from "../../../domain/rule-set/rule-set-types.ts";
import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import type { CheckPiece } from "../settings-sources.ts";

export type ExamplesFailure = FileReadFailure | EngineFailure;

type ExamplesLookup = {
  readonly installRoot: AbsolutePath;
  readonly ruleSetRoot: AbsolutePath;
  readonly check: CheckNames;
  readonly engine: EngineId;
};

export type NamedCheckExamples = {
  readonly piece: CheckPiece;
  readonly examples: readonly SourceCase[];
};

export type NamedCheckExamplesRepository = {
  readonly read: (request: ExamplesLookup) => Result<NamedCheckExamples, ExamplesFailure>;
};
