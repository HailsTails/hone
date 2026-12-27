import { gatheredOutcomes, listedOutcome } from "../gathered-outcomes.ts";
import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { Result } from "../result.ts";
import type { CheckBinding } from "./check-binding.ts";
import type {
  BoundCheckException,
  BoundCheckHit,
  BoundCheckMeasurement,
  CheckHit,
  CheckMeasurement,
  CheckNativeException,
} from "./check-observations.ts";
import type { BoundFilesWithoutTypes, FilesWithoutTypes } from "./checks-run-report.ts";
import { type RunnerFailure, createInvalidOutputFailure } from "./runner-failure.ts";

type CheckObservations = {
  readonly hits: readonly CheckHit[];
  readonly measured: readonly CheckMeasurement[];
  readonly inapplicable: readonly CheckMeasurement[];
  readonly nativeExceptions: readonly CheckNativeException[];
  readonly withoutTypes?: readonly FilesWithoutTypes[];
};

type ObservationRequest = {
  readonly files: readonly RepoPath[];
  readonly bindings: readonly CheckBinding[];
};

type RequestedChecks = {
  readonly checks: ReadonlyMap<CheckAddressText, CheckBinding>;
  readonly files: ReadonlySet<RepoPath>;
};

type BoundObservations = {
  readonly hits: readonly BoundCheckHit[];
  readonly measured: readonly BoundCheckMeasurement[];
  readonly inapplicable: readonly BoundCheckMeasurement[];
  readonly nativeExceptions: readonly BoundCheckException[];
  readonly withoutTypes?: readonly BoundFilesWithoutTypes[];
};

const bindFileObservations = <Observation extends CheckMeasurement>(
  request: RequestedChecks & {
    readonly kind: "a hit" | "a measured pair" | "an inapplicable pair";
    readonly observations: readonly Observation[];
  },
): Result<readonly (Observation & Pick<CheckBinding, "ruleSet">)[], RunnerFailure> =>
  gatheredOutcomes({
    outcomes: request.observations.map((observation) => {
      const { check, file } = observation;
      const binding = request.checks.get(check);
      return binding === undefined || !request.files.has(file)
        ? createInvalidOutputFailure({
            detail: `${request.kind} names ${check} in ${file}, which the request did not hold`,
          })
        : { outcome: "ok", value: [{ ...observation, ruleSet: binding.ruleSet }] };
    }),
  });

const bindException = (
  request: Pick<RequestedChecks, "checks"> & { readonly exception: CheckNativeException },
): Result<BoundCheckException, RunnerFailure> => {
  const { exception } = request;
  const binding = request.checks.get(exception.check);
  return binding === undefined
    ? createInvalidOutputFailure({
        detail: `a native exception names ${exception.check}, which the request did not hold`,
      })
    : { outcome: "ok", value: { ...exception, ruleSet: binding.ruleSet } };
};

const bindFilesWithoutTypes = (
  request: Pick<RequestedChecks, "checks"> & { readonly unread: FilesWithoutTypes },
): Result<BoundFilesWithoutTypes, RunnerFailure> => {
  const { unread } = request;
  if (unread.reason !== "options-off") return { outcome: "ok", value: unread };
  const binding = request.checks.get(unread.check);
  return binding === undefined
    ? createInvalidOutputFailure({
        detail: `a tsconfig with options off names ${unread.check}, which the request did not hold`,
      })
    : { outcome: "ok", value: { ...unread, ruleSet: binding.ruleSet } };
};

export const checkedObservations = (request: {
  readonly requested: ObservationRequest;
  readonly report: CheckObservations;
}): Result<BoundObservations, RunnerFailure> => {
  const { requested, report } = request;
  const checks = new Map(requested.bindings.map((binding) => [binding.address, binding]));
  const files = new Set(requested.files);
  const hits = bindFileObservations({ kind: "a hit", observations: report.hits, checks, files });
  if (hits.outcome === "failed") return hits;
  const measured = bindFileObservations({
    kind: "a measured pair",
    observations: report.measured,
    checks,
    files,
  });
  if (measured.outcome === "failed") return measured;
  const inapplicable = bindFileObservations({
    kind: "an inapplicable pair",
    observations: report.inapplicable,
    checks,
    files,
  });
  if (inapplicable.outcome === "failed") return inapplicable;
  const nativeExceptions = gatheredOutcomes({
    outcomes: report.nativeExceptions.map((exception) =>
      listedOutcome({ outcome: bindException({ checks, exception }) }),
    ),
  });
  if (nativeExceptions.outcome === "failed") return nativeExceptions;
  const withoutTypes = gatheredOutcomes({
    outcomes: (report.withoutTypes ?? []).map((unread) =>
      listedOutcome({ outcome: bindFilesWithoutTypes({ checks, unread }) }),
    ),
  });
  return withoutTypes.outcome === "failed"
    ? withoutTypes
    : {
        outcome: "ok",
        value: {
          hits: hits.value,
          measured: measured.value,
          inapplicable: inapplicable.value,
          nativeExceptions: nativeExceptions.value,
          ...(report.withoutTypes === undefined ? {} : { withoutTypes: withoutTypes.value }),
        },
      };
};
