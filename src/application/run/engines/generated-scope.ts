import { createConventionReaders } from "../../../domain/settings/checks-reading-convention.ts";
import { mapPairToGeneratedScope } from "../../../domain/settings/generated.ts";
import type { NamedEngineRun, NamedEngineRunRequest } from "../../ports/engine/engine-run.ts";

export const mapRunToGeneratedScope = (request: {
  readonly run: NamedEngineRun;
  readonly requested: Pick<NamedEngineRunRequest, "bindings" | "generated">;
}): NamedEngineRun => {
  const { run } = request;
  const reading = {
    readers: createConventionReaders({
      convention: "generated",
      checks: request.requested.bindings,
    }),
    generated: request.requested.generated,
  };
  const measured = Map.groupBy(run.measured, (pair) =>
    mapPairToGeneratedScope({ ...reading, ...pair }),
  );
  return {
    ...run,
    hits: run.hits.filter((hit) => mapPairToGeneratedScope({ ...reading, ...hit }) === "authored"),
    nativeExceptions: run.nativeExceptions.filter(
      (exception) =>
        exception.kind === "command-line-option" ||
        mapPairToGeneratedScope({ ...reading, ...exception }) === "authored",
    ),
    measured: measured.get("authored") ?? [],
    coverage:
      run.coverage.kind === "scoped"
        ? {
            ...run.coverage,
            inapplicable: [...run.coverage.inapplicable, ...(measured.get("generated") ?? [])],
          }
        : run.coverage,
  };
};
