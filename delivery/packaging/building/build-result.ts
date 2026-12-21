import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { Result } from "../../../src/domain/result.ts";

export type Built<Value> = Result<Value, string>;

export const createBuildFailure = (request: {
  readonly label: string;
  readonly detail: string;
}): Built<never> => ({
  outcome: "failed",
  error: `FAIL: ${request.label}: ${request.detail}`,
});

export const readBuildText = (request: {
  readonly read: FileTextPort["read"];
  readonly path: string;
}): Built<string> => {
  const read = request.read({ path: request.path });
  return read.outcome === "failed"
    ? createBuildFailure({ label: `read ${request.path}`, detail: read.error.detail })
    : read;
};

export const mapProblemsToBuilt = (request: {
  readonly label: string;
  readonly problems: readonly string[];
}): Built<null> =>
  request.problems.length === 0
    ? { outcome: "ok", value: null }
    : createBuildFailure({ label: request.label, detail: request.problems.join("; ") });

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
