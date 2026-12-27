import {
  mapTextToCheckNames,
  type CheckAddressText,
  mapCheckToAddressText,
} from "../../../domain/language-layer/check-address-text.ts";
import { mapClauseToChecks } from "../../../domain/records/upgrade/clause-checks.ts";
import type { ExceptionRecord } from "../../../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import type { ClauseNameRefusal } from "../../../domain/records/upgrade/upgrade-refusal.ts";
import type { VersionOneContent } from "../../../domain/records/upgrade/version-one-clauses.ts";
import type {
  Finding,
  GovernedRun,
} from "../../../domain/records/upgrade/version-one-observation-types.ts";
import type { NativeException } from "../../../domain/records/upgrade/version-one-observation-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import {
  type ClauseIndex,
  createGroupedClauseIndex,
  readClauseEntry,
} from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { CheckHit, CheckNativeException } from "../../../domain/runner/check-observations.ts";
import type { AnsweredFile } from "../../../domain/runner/checks-run-report.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { SelectedClause } from "../../../domain/settings/upgrade/selection/selection.ts";
import type { EngineFindings, EnginePassFailure } from "../../ports/upgrade/engine-pass.ts";

type VersionOneNames = ReadonlyMap<EngineId, ReadonlyMap<CheckAddressText, ClauseAddress>>;

type CheckEngineObservations = {
  readonly mechanism: EngineId;
  readonly hits: readonly CheckHit[];
  readonly nativeExceptions: readonly CheckNativeException[];
  readonly coverableKinds: GovernedRun["coverableKinds"];
};

type SelectedCheckName = {
  readonly mechanism: EngineId;
  readonly name: CheckAddressText;
  readonly address: ClauseAddress;
};

type NamedClause = {
  readonly address: ClauseAddress;
  readonly named: readonly SelectedCheckName[];
};

const listRepeatedNames = (request: {
  readonly named: readonly SelectedCheckName[];
}): ReadonlySet<SelectedCheckName> =>
  new Set(
    [
      ...Map.groupBy(request.named, ({ mechanism, name }) => `${mechanism} ${name}`).values(),
    ].flatMap(([, ...repeats]) => repeats),
  );

const mapClauseToRefusals = (request: {
  readonly clause: NamedClause;
  readonly repeated: ReadonlySet<SelectedCheckName>;
}): readonly ClauseNameRefusal[] =>
  request.clause.named.length === 0
    ? [{ kind: "clause-without-check", clause: request.clause.address }]
    : request.clause.named
        .filter((each) => request.repeated.has(each))
        .map((each) => ({
          kind: "check-on-several-clauses",
          check: each.name,
          mechanism: each.mechanism,
        }));

const mapNamesToEngines = (request: {
  readonly named: readonly SelectedCheckName[];
}): VersionOneNames =>
  new Map(
    [...Map.groupBy(request.named, ({ mechanism }) => mechanism)].map(([mechanism, named]) => [
      mechanism,
      new Map(named.map(({ name, address }) => [name, address])),
    ]),
  );

export const createVersionOneNames = (request: {
  readonly selected: readonly SelectedClause[];
  readonly versionOne: Pick<VersionOneContent, "clauseChecks">;
}): Result<VersionOneNames, EnginePassFailure> => {
  const { clauseChecks } = request.versionOne;
  const clauses = request.selected.map(({ address, mechanism }): NamedClause => ({
    address,
    named: mapClauseToChecks({ clauseChecks, clause: address }).map((check) => ({
      mechanism,
      name: mapCheckToAddressText({ check }),
      address,
    })),
  }));
  const named = clauses.flatMap((clause) => clause.named);
  const repeated = listRepeatedNames({ named });
  const [refusal, ...refusals] = clauses.flatMap((clause) =>
    mapClauseToRefusals({ clause, repeated }),
  );
  return refusal === undefined
    ? { outcome: "ok", value: mapNamesToEngines({ named }) }
    : {
        outcome: "failed",
        error: { kind: "version-one-names-refused", refusals: [refusal, ...refusals] },
      };
};

const clauseFor = (request: {
  readonly names: VersionOneNames;
  readonly mechanism: EngineId;
  readonly check: CheckAddressText;
}): Result<ClauseAddress, EnginePassFailure> => {
  const clause = request.names.get(request.mechanism)?.get(request.check);
  return clause === undefined
    ? {
        outcome: "failed",
        error: {
          kind: "check-without-version-one-clause",
          mechanism: request.mechanism,
          check: request.check,
        },
      }
    : { outcome: "ok", value: clause };
};

const versionOneFinding = (request: {
  readonly names: VersionOneNames;
  readonly mechanism: EngineId;
  readonly hit: CheckHit;
}): Result<Finding, EnginePassFailure> => {
  const { check, ...observed } = request.hit;
  const clause = clauseFor({ ...request, check });
  return clause.outcome === "failed"
    ? clause
    : {
        outcome: "ok",
        value: { ...observed, clause: clause.value, mechanism: request.mechanism },
      };
};

const createVersionOneException = (request: {
  readonly names: VersionOneNames;
  readonly mechanism: EngineId;
  readonly native: CheckNativeException;
}): Result<NativeException, EnginePassFailure> => {
  const { check, ...native } = request.native;
  const clause = clauseFor({ ...request, check });
  if (clause.outcome === "failed") return clause;
  return {
    outcome: "ok",
    value:
      native.kind === "inline-disable"
        ? {
            kind: native.kind,
            file: native.file,
            line: native.line,
            text: native.text,
            clause: clause.value,
            reach: native.reach === "one-check" ? "one-clause" : "every-selected-clause",
          }
        : { ...native, clause: clause.value },
  };
};

const versionOneRun = (request: {
  readonly names: VersionOneNames;
  readonly run: CheckEngineObservations;
}): Result<
  { readonly findings: readonly Finding[]; readonly run: GovernedRun },
  EnginePassFailure
> => {
  const { names, run } = request;
  const { mechanism, coverableKinds } = run;
  const findings = everyOk({
    entries: run.hits,
    resolve: (hit) => versionOneFinding({ names, mechanism, hit }),
  });
  if (findings.outcome === "failed") return findings;
  const exceptions = everyOk({
    entries: run.nativeExceptions,
    resolve: (native) => createVersionOneException({ names, mechanism, native }),
  });
  return exceptions.outcome === "failed"
    ? exceptions
    : {
        outcome: "ok",
        value: {
          findings: findings.value,
          run: { mechanism, coverableKinds, nativeExceptions: exceptions.value },
        },
      };
};

export const versionOneObservationsOf = (request: {
  readonly names: VersionOneNames;
  readonly runs: readonly CheckEngineObservations[];
}): Result<EngineFindings, EnginePassFailure> => {
  const readings = everyOk({
    entries: request.runs,
    resolve: (run) => versionOneRun({ names: request.names, run }),
  });
  return readings.outcome === "failed"
    ? readings
    : {
        outcome: "ok",
        value: {
          findings: readings.value.flatMap(({ findings }) => findings),
          runs: readings.value.map(({ run }) => run),
        },
      };
};

type ClauseCheckName = { readonly clause: ClauseAddress; readonly name: CheckAddressText };

const createClauseCheckNames = (request: {
  readonly names: VersionOneNames;
}): ReadonlyMap<EngineId, ClauseIndex<readonly ClauseCheckName[]>> =>
  new Map(
    [...request.names].map(([mechanism, bindings]) => [
      mechanism,
      createGroupedClauseIndex({
        members: [...bindings].map(([name, clause]) => ({ clause, name })),
      }),
    ]),
  );

export const mapRecordsToVersionOneAnsweredFiles = (request: {
  readonly names: VersionOneNames;
  readonly records: readonly ExceptionRecord[];
}): readonly AnsweredFile[] => {
  const clauseCheckNames = createClauseCheckNames(request);
  return request.records.flatMap((record) => {
    if (record.kind === "clause-wide-carve-out") return [];
    const index = clauseCheckNames.get(record.mechanism);
    if (index === undefined) return [];
    return (readClauseEntry({ index, clause: record.clause }) ?? []).flatMap(({ name }) => {
      const names = mapTextToCheckNames({ text: name });
      return names === undefined
        ? []
        : [
            {
              ruleSet: record.clause.ruleSet,
              symptom: names.symptom,
              check: names.check,
              file: record.file,
            },
          ];
    });
  });
};
