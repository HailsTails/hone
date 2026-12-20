import type { Finding, GovernedRun } from "../../../domain/finding/governance.ts";
import {
  mapTextToCheckNames,
  type CheckAddressText,
  mapCheckToAddressText,
} from "../../../domain/language-layer/check-address-text.ts";
import { createRuleContent } from "../../../domain/language-layer/rule-content.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import {
  createClauseChecks,
  mapClauseToChecks,
} from "../../../domain/records/upgrade/clause-checks.ts";
import type { UpgradeCatalogue } from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import {
  type ClauseIndex,
  clauseAddressText,
  createGroupedClauseIndex,
  readClauseEntry,
} from "../../../domain/rule-set/clause-address.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type { CheckHit, CheckNativeException } from "../../../domain/runner/check-observations.ts";
import type { AnsweredFile } from "../../../domain/runner/checks-run-report.ts";
import type { NativeException } from "../../../domain/runner/runner-result-types.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { SelectedClause } from "../../../domain/settings/selection/selection.ts";
import type { EngineFindings, EnginePassFailure } from "../../ports/upgrade/engine-pass.ts";

type VersionOneNames = ReadonlyMap<EngineId, ReadonlyMap<CheckAddressText, ClauseAddress>>;

type CheckEngineObservations = {
  readonly mechanism: EngineId;
  readonly hits: readonly CheckHit[];
  readonly nativeExceptions: readonly CheckNativeException[];
  readonly coverableKinds: GovernedRun["coverableKinds"];
};

const refused = (detail: string): Result<never, EnginePassFailure> => ({
  outcome: "failed",
  error: { kind: "version-one-run-failed", detail },
});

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
}): readonly string[] =>
  request.clause.named.length === 0
    ? [`${clauseAddressText({ address: request.clause.address })} maps to no check`]
    : request.clause.named
        .filter((each) => request.repeated.has(each))
        .map((each) => `${each.name} maps to more than one selected clause on ${each.mechanism}`);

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
  readonly catalogues: readonly UpgradeCatalogue[];
}): Result<VersionOneNames, EnginePassFailure> => {
  const clauseChecks = createClauseChecks({
    versionOneClauses: request.catalogues.map(({ versionOneClauses }) => versionOneClauses),
    content: createRuleContent({ catalogues: request.catalogues }),
  });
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
  const [first] = clauses.flatMap((clause) => mapClauseToRefusals({ clause, repeated }));
  return first === undefined
    ? { outcome: "ok", value: mapNamesToEngines({ named }) }
    : refused(first);
};

const clauseFor = (request: {
  readonly names: VersionOneNames;
  readonly mechanism: EngineId;
  readonly check: CheckAddressText;
}): Result<ClauseAddress, EnginePassFailure> => {
  const clause = request.names.get(request.mechanism)?.get(request.check);
  return clause === undefined
    ? refused(
        `${request.mechanism} reported ${request.check} without a selected version one clause`,
      )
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
