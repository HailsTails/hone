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
  ObservedPair,
} from "./check-observations.ts";
import type { BoundFilesWithoutTypes, FilesWithoutTypes } from "./checks-run-report.ts";
import type { JudgedBinding } from "./judged-binding.ts";
import { createInvalidOutputFailure, type RunnerFailure } from "./runner-failure.ts";

type CheckObservations = {
  readonly hits: readonly CheckHit[];
  readonly measured: readonly CheckMeasurement[];
  readonly inapplicable: readonly CheckMeasurement[];
  readonly nativeExceptions: readonly CheckNativeException[];
  readonly withoutTypes?: readonly FilesWithoutTypes[];
};

type ObservationRequest = {
  readonly judged: readonly JudgedBinding[];
};

type RequestedCheck = {
  readonly binding: CheckBinding;
  readonly files: ReadonlySet<RepoPath>;
};

type RequestedChecks = {
  readonly checks: ReadonlyMap<CheckAddressText, RequestedCheck>;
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
    readonly observed: ObservedPair;
    readonly observations: readonly Observation[];
  },
): Result<readonly (Observation & Pick<CheckBinding, "ruleSet">)[], RunnerFailure> =>
  gatheredOutcomes({
    outcomes: request.observations.map((observation) => {
      const { check, file } = observation;
      const requested = request.checks.get(check);
      return requested === undefined || !requested.files.has(file)
        ? createInvalidOutputFailure({
            fault: { kind: "pair-not-requested", observed: request.observed, check, file },
          })
        : { outcome: "ok", value: [{ ...observation, ruleSet: requested.binding.ruleSet }] };
    }),
  });

const bindException = (
  request: Pick<RequestedChecks, "checks"> & { readonly exception: CheckNativeException },
): Result<BoundCheckException, RunnerFailure> => {
  const { exception } = request;
  const requested = request.checks.get(exception.check);
  return requested === undefined
    ? createInvalidOutputFailure({
        fault: { kind: "exception-not-requested", check: exception.check },
      })
    : { outcome: "ok", value: { ...exception, ruleSet: requested.binding.ruleSet } };
};

const bindFilesWithoutTypes = (
  request: Pick<RequestedChecks, "checks"> & { readonly unread: FilesWithoutTypes },
): Result<BoundFilesWithoutTypes, RunnerFailure> => {
  const { unread } = request;
  if (unread.reason !== "options-off") return { outcome: "ok", value: unread };
  const requested = request.checks.get(unread.check);
  return requested === undefined
    ? createInvalidOutputFailure({
        fault: { kind: "options-off-not-requested", check: unread.check },
      })
    : { outcome: "ok", value: { ...unread, ruleSet: requested.binding.ruleSet } };
};

export const createBoundObservations = (request: {
  readonly requested: ObservationRequest;
  readonly report: CheckObservations;
}): Result<BoundObservations, RunnerFailure> => {
  const { requested, report } = request;
  const checks = new Map(
    requested.judged.map(({ binding, files }) => [
      binding.address,
      { binding, files: new Set(files) },
    ]),
  );
  const hits = bindFileObservations({ observed: "hit", observations: report.hits, checks });
  if (hits.outcome === "failed") return hits;
  const measured = bindFileObservations({
    observed: "measured",
    observations: report.measured,
    checks,
  });
  if (measured.outcome === "failed") return measured;
  const inapplicable = bindFileObservations({
    observed: "inapplicable",
    observations: report.inapplicable,
    checks,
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
