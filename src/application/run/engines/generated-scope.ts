import type { CheckAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { GeneratedFiles } from "../../../domain/settings/conventions.ts";
import { mapFileToGeneratedFiles } from "../../../domain/settings/generated.ts";
import type { NamedEngineRun, NamedEngineRunRequest } from "../../ports/engine/engine-run.ts";

type GeneratedReading = {
  readonly readers: ReadonlySet<CheckAddressText>;
  readonly generated: readonly GeneratedFiles[];
};

const mapPairToGeneratedScope = (
  request: GeneratedReading & { readonly check: CheckAddressText; readonly file: RepoPath },
): "generated" | "authored" =>
  request.readers.has(request.check) &&
  mapFileToGeneratedFiles({ generated: request.generated, file: request.file }) !== undefined
    ? "generated"
    : "authored";

export const mapRunToGeneratedScope = (request: {
  readonly run: NamedEngineRun;
  readonly requested: Pick<NamedEngineRunRequest, "bindings" | "generated">;
}): NamedEngineRun => {
  const { run } = request;
  const reading: GeneratedReading = {
    readers: new Set(
      request.requested.bindings
        .filter((binding) => binding.conventions?.includes("generated") === true)
        .map((binding) => binding.address),
    ),
    generated: request.requested.generated,
  };
  const generatedMeasured = run.measured.filter(
    (pair) => mapPairToGeneratedScope({ ...reading, ...pair }) === "generated",
  );
  return {
    ...run,
    hits: run.hits.filter((hit) => mapPairToGeneratedScope({ ...reading, ...hit }) === "authored"),
    nativeExceptions: run.nativeExceptions.filter(
      (exception) =>
        !("file" in exception) ||
        mapPairToGeneratedScope({ ...reading, ...exception }) === "authored",
    ),
    measured: run.measured.filter(
      (pair) => mapPairToGeneratedScope({ ...reading, ...pair }) === "authored",
    ),
    coverage:
      run.coverage.kind === "scoped"
        ? { ...run.coverage, inapplicable: [...run.coverage.inapplicable, ...generatedMeasured] }
        : run.coverage,
  };
};
