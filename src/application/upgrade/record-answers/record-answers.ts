import type { Finding, GovernedRun } from "../../../domain/finding/governance.ts";
import { mapCheckToEngineBinding } from "../../../domain/language-layer/rule-content.ts";
import type { Check } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import type { GovernanceResult } from "../../../domain/records/discipline-exceptions/governance.ts";
import {
  mapAddressToNamedCheck,
  mapClauseToChecks,
} from "../../../domain/records/upgrade/clause-checks.ts";
import {
  mapFindingToSymptomReading,
  type VersionOneContent,
} from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import {
  clauseAddressText,
  compareClauseAddresses,
} from "../../../domain/rule-set/clause-address.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { compareRuleSets } from "../../../domain/rule-set/rule-set-facts.ts";
import type {
  AuthorisedLocationRecord,
  CarveOutAnswered,
  FileCarveOutRecord,
  LocationAnswered,
  OracleFailure,
  RecordAnswered,
} from "../../ports/upgrade/record-answer-oracle.ts";

export type RecordAnswersRequest = {
  readonly records: readonly ExceptionRecord[];
  readonly governed: GovernanceResult;
  readonly runs: readonly GovernedRun[];
  readonly versionOne: Catalogued;
};

type Catalogued = Pick<VersionOneContent, "catalogues" | "clauseChecks">;

const attributionFailureOf = (request: { readonly finding: Finding }): OracleFailure => ({
  kind: "finding-not-attributable",
  clause: clauseAddressText({ address: request.finding.clause }),
  file: request.finding.file,
  check: request.finding.check,
});

const mapClauseToMeasuredChecks = (request: {
  readonly versionOne: Pick<VersionOneContent, "clauseChecks">;
  readonly clause: ClauseAddress;
  readonly address: string | undefined;
  readonly mechanism: EngineId;
}): readonly Check[] => {
  const { clauseChecks } = request.versionOne;
  const { clause } = request;
  const named = mapAddressToNamedCheck({ clauseChecks, clause, address: request.address });
  const checks =
    named.named === "unnamed"
      ? mapClauseToChecks({ clauseChecks, clause })
      : named.named === "check"
        ? [named.check]
        : [];
  return checks.filter(
    (check) => mapCheckToEngineBinding({ check, engine: request.mechanism }) === "bound",
  );
};

const mapFindingToChecks = (
  request: Pick<RecordAnswersRequest, "versionOne"> & { readonly finding: Finding },
): readonly Check[] => {
  const { finding } = request;
  const held = request.versionOne.catalogues.find(
    ({ ruleSet }) => compareRuleSets({ left: ruleSet, right: finding.clause.ruleSet }) === "same",
  );
  if (held === undefined) return [];
  const measured = mapClauseToMeasuredChecks({
    versionOne: request.versionOne,
    clause: finding.clause,
    address: finding.check,
    mechanism: finding.mechanism,
  });
  if (finding.check !== undefined) return measured;
  const reading = mapFindingToSymptomReading({ clauses: held.versionOneClauses, finding });
  if (reading.reading !== "named") return [];
  const matches = measured.filter(({ symptom }) => symptom.name === reading.symptom.name);
  return matches.length === 1 ? matches : [];
};

const mapFindingsToChecks = (
  request: Pick<RecordAnswersRequest, "versionOne"> & { readonly findings: readonly Finding[] },
): Result<readonly Check[], OracleFailure> => {
  const sited = request.findings.map((finding) => ({
    finding,
    checks: mapFindingToChecks({ versionOne: request.versionOne, finding }),
  }));
  const unsited = sited.find(({ checks }) => checks.length === 0);
  return unsited === undefined
    ? { outcome: "ok", value: sited.flatMap(({ checks }) => checks) }
    : { outcome: "failed", error: attributionFailureOf({ finding: unsited.finding }) };
};

const doublyHeldFailureOf = (request: {
  readonly record: FileCarveOutRecord;
  readonly governed: GovernanceResult;
}): OracleFailure | undefined =>
  request.governed.doublyHeld.some(
    (pair) =>
      pair.file === request.record.file &&
      compareClauseAddresses({ left: pair.clause, right: request.record.clause }) === "same",
  )
    ? {
        kind: "record-doubly-held",
        clause: clauseAddressText({ address: request.record.clause }),
        file: request.record.file,
      }
    : undefined;

const findingsExemptedBy = (request: {
  readonly record: ExceptionRecord;
  readonly governed: GovernanceResult;
}): readonly Finding[] =>
  request.governed.exempted
    .filter((exempted) => exempted.by.includes(request.record))
    .map((exempted) => exempted.finding);

const mapSuppressionsToChecks = (request: {
  readonly record: FileCarveOutRecord;
  readonly runs: readonly GovernedRun[];
  readonly versionOne: Pick<VersionOneContent, "clauseChecks">;
}): readonly Check[] => {
  const { record, runs } = request;
  return runs
    .filter((run) => run.mechanism === record.mechanism)
    .flatMap((run) =>
      run.nativeExceptions
        .filter(
          (exception) =>
            exception.kind !== "config-override" &&
            exception.kind !== "command-line-option" &&
            run.coverableKinds.includes(exception.kind) &&
            exception.file === record.file &&
            compareClauseAddresses({ left: exception.clause, right: record.clause }) === "same",
        )
        .flatMap((exception) =>
          mapClauseToMeasuredChecks({
            versionOne: request.versionOne,
            clause: exception.clause,
            address: exception.check,
            mechanism: run.mechanism,
          }),
        ),
    );
};

const mapCarveOutToAnswered = (
  request: Pick<RecordAnswersRequest, "versionOne"> & {
    readonly record: FileCarveOutRecord;
    readonly governed: GovernanceResult;
    readonly runs: readonly GovernedRun[];
  },
): Result<CarveOutAnswered, OracleFailure> => {
  const { record, governed } = request;
  const doublyHeld = doublyHeldFailureOf({ record, governed });
  if (doublyHeld !== undefined) {
    return { outcome: "failed", error: doublyHeld };
  }
  const credited = findingsExemptedBy({ record, governed });
  if (credited.length > 0) {
    const checks = mapFindingsToChecks({ ...request, findings: credited });
    return checks.outcome === "failed"
      ? checks
      : {
          outcome: "ok",
          value: {
            kind: "file-carve-out",
            record,
            answer: { credit: "findings", checks: checks.value },
          },
        };
  }
  return {
    outcome: "ok",
    value: {
      kind: "file-carve-out",
      record,
      answer: governed.stale.includes(record)
        ? { credit: "nothing" }
        : {
            credit: "suppression-only",
            checks: mapSuppressionsToChecks(request),
          },
    },
  };
};

const mapLocationToAnswered = (
  request: Pick<RecordAnswersRequest, "versionOne"> & {
    readonly record: AuthorisedLocationRecord;
    readonly governed: GovernanceResult;
  },
): Result<LocationAnswered, OracleFailure> => {
  const { record, governed } = request;
  const credited = findingsExemptedBy({ record, governed });
  if (credited.length === 0) {
    return {
      outcome: "ok",
      value: { kind: "authorised-location", record, answer: { reach: "whole-clause" } },
    };
  }
  const checks = mapFindingsToChecks({ ...request, findings: credited });
  return checks.outcome === "failed"
    ? checks
    : {
        outcome: "ok",
        value: {
          kind: "authorised-location",
          record,
          answer: { reach: "answered-checks", checks: checks.value },
        },
      };
};

const mapRecordToAnswered = (
  request: Pick<RecordAnswersRequest, "versionOne"> & {
    readonly record: ExceptionRecord;
    readonly governed: GovernanceResult;
    readonly runs: readonly GovernedRun[];
  },
): readonly Result<RecordAnswered, OracleFailure>[] => {
  const { record } = request;
  switch (record.kind) {
    case "file-carve-out":
      return [mapCarveOutToAnswered({ ...request, record })];
    case "authorised-location":
      return [mapLocationToAnswered({ ...request, record })];
    case "clause-wide-carve-out":
      return [];
  }
};

export const createRecordAnswers = (
  request: RecordAnswersRequest,
): Result<readonly RecordAnswered[], OracleFailure> => {
  const answered = request.records.flatMap((record) =>
    mapRecordToAnswered({
      record,
      governed: request.governed,
      runs: request.runs,
      versionOne: request.versionOne,
    }),
  );
  const failed = answered.find((each) => each.outcome === "failed");
  return (
    failed ?? {
      outcome: "ok",
      value: answered.flatMap((each) => (each.outcome === "ok" ? [each.value] : [])),
    }
  );
};
