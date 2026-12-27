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
import { createInvalidOutputFailure, type RunnerFailure } from "./runner-failure.ts";

type CheckObservations = {
  readonly hits: readonly CheckHit[];
  readonly measured: readonly CheckMeasurement[];
  readonly inapplicable: readonly CheckMeasurement[];
  readonly nativeExceptions: readonly CheckNativeException[];
  readonly withoutTypes?: readonly FilesWithoutTypes[];
};

type ObservationRequest = {
  readonly files: readonly RepoPath[];
  readonly vendoredPaths: readonly RepoPath[];
  readonly bindings: readonly CheckBinding[];
};

type RequestedChecks = {
  readonly checks: ReadonlyMap<CheckAddressText, CheckBinding>;
  readonly files: ReadonlySet<RepoPath>;
};

type NameablePaths = RequestedChecks & { readonly vendoredPaths: ReadonlySet<RepoPath> };

type PathRequest = "requested" | "not-requested";

const mapPathToRequest = (
  request: Omit<NameablePaths, "checks"> & {
    readonly binding: CheckBinding;
    readonly file: RepoPath;
  },
): PathRequest => {
  const { files, vendoredPaths, binding, file } = request;
  if (files.has(file)) return "requested";
  return vendoredPaths.has(file) && binding.conventions?.includes("vendored") === true
    ? "requested"
    : "not-requested";
};

type BoundObservations = {
  readonly hits: readonly BoundCheckHit[];
  readonly measured: readonly BoundCheckMeasurement[];
  readonly inapplicable: readonly BoundCheckMeasurement[];
  readonly nativeExceptions: readonly BoundCheckException[];
  readonly withoutTypes?: readonly BoundFilesWithoutTypes[];
};

const bindFileObservations = <Observation extends CheckMeasurement>(
  request: NameablePaths & {
    readonly observed: ObservedPair;
    readonly observations: readonly Observation[];
  },
): Result<readonly (Observation & Pick<CheckBinding, "ruleSet">)[], RunnerFailure> =>
  gatheredOutcomes({
    outcomes: request.observations.map((observation) => {
      const { check, file } = observation;
      const binding = request.checks.get(check);
      return binding === undefined ||
        mapPathToRequest({ ...request, binding, file }) === "not-requested"
        ? createInvalidOutputFailure({
            fault: { kind: "pair-not-requested", observed: request.observed, check, file },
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
        fault: { kind: "exception-not-requested", check: exception.check },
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
        fault: { kind: "options-off-not-requested", check: unread.check },
      })
    : { outcome: "ok", value: { ...unread, ruleSet: binding.ruleSet } };
};

export const createBoundObservations = (request: {
  readonly requested: ObservationRequest;
  readonly report: CheckObservations;
}): Result<BoundObservations, RunnerFailure> => {
  const { requested, report } = request;
  const checks = new Map(requested.bindings.map((binding) => [binding.address, binding]));
  const files = new Set(requested.files);
  const vendoredPaths = new Set(requested.vendoredPaths);
  const hits = bindFileObservations({
    observed: "hit",
    observations: report.hits,
    checks,
    files,
    vendoredPaths,
  });
  if (hits.outcome === "failed") return hits;
  const measured = bindFileObservations({
    observed: "measured",
    observations: report.measured,
    checks,
    files,
    vendoredPaths,
  });
  if (measured.outcome === "failed") return measured;
  const inapplicable = bindFileObservations({
    observed: "inapplicable",
    observations: report.inapplicable,
    checks,
    files,
    vendoredPaths,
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
