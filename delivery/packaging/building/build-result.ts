import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { EffectFailure } from "../../install-proof/install-proof-ports.ts";
import type { BuildFailure, BuildFileStep } from "./build-failure.ts";

export type Built<Value> = Result<Value, BuildFailure>;

export const createFileStepFailure = (request: {
  readonly step: BuildFileStep;
  readonly path: string;
  readonly detail: EffectFailure;
}): Built<never> => ({ outcome: "failed", error: { kind: "file-step-failed", ...request } });

export const readBuildText = (request: {
  readonly read: FileTextPort["read"];
  readonly path: string;
}): Built<string> => {
  const read = request.read({ path: request.path });
  return read.outcome === "failed"
    ? createFileStepFailure({ step: "read", path: request.path, detail: read.error.detail })
    : read;
};

export const createBuiltList = <Value>(request: {
  readonly results: readonly Built<Value>[];
}): Built<readonly Value[]> =>
  request.results.reduce<Built<readonly Value[]>>(
    (sofar, next) => {
      if (sofar.outcome === "failed") {
        return sofar;
      }
      return next.outcome === "failed"
        ? next
        : { outcome: "ok", value: [...sofar.value, next.value] };
    },
    { outcome: "ok", value: [] },
  );
