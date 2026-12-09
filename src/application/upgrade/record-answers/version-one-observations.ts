import type { Finding, GovernedRun } from "../../../domain/finding/governance.ts";
import {
  checkNamesOf,
  type CheckAddressText,
} from "../../../domain/language-layer/check-address-text.ts";
import { checkAddressOf } from "../../../domain/language-layer/check-address.ts";
import {
  createClauseChecks,
  mapClauseToChecks,
} from "../../../domain/language-layer/clause-checks.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { clauseAddressText, sameClauseAddress } from "../../../domain/rule-set/clause-address.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type { CheckHit, CheckNativeException } from "../../../domain/runner/check-observations.ts";
import type { AnsweredFile } from "../../../domain/runner/checks-run-report.ts";
import type { NativeException } from "../../../domain/runner/runner-result-types.ts";
import type { RuleSetCatalogue } from "../../../domain/settings/check-choices.ts";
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
  readonly at: number;
  readonly mechanism: EngineId;
  readonly name: CheckAddressText;
  readonly address: ClauseAddress;
};

type NamingRefusal = { readonly at: number; readonly detail: string };

const mapNamesToEngines = (request: {
  readonly named: readonly SelectedCheckName[];
}): VersionOneNames =>
  new Map(
    [...new Set(request.named.map(({ mechanism }) => mechanism))].map((mechanism) => [
      mechanism,
      new Map(
        request.named
          .filter((each) => each.mechanism === mechanism)
          .map(({ name, address }) => [name, address]),
      ),
    ]),
  );

export const versionOneNamesOf = (request: {
  readonly selected: readonly SelectedClause[];
  readonly catalogues: readonly RuleSetCatalogue[];
}): Result<VersionOneNames, EnginePassFailure> => {
  const clauseChecks = createClauseChecks({
    catalogues: request.catalogues.map(({ catalogue }) => catalogue),
  });
  const clauses = request.selected.map(({ address, mechanism }, at) => ({
    at,
    address,
    mechanism,
    checks: mapClauseToChecks({ clauseChecks, clause: address }),
  }));
  const named = clauses.flatMap(({ at, address, mechanism, checks }) =>
    checks.map((check): SelectedCheckName => ({
      at,
      mechanism,
      name: checkAddressOf({ check }),
      address,
    })),
  );
  const [first] = [
    ...clauses.flatMap(({ at, address, checks }): readonly NamingRefusal[] =>
      checks.length === 0
        ? [{ at, detail: `${clauseAddressText({ address })} maps to no check` }]
        : [],
    ),
    ...named.flatMap((each, index): readonly NamingRefusal[] =>
      named
        .slice(0, index)
        .some((earlier) => earlier.mechanism === each.mechanism && earlier.name === each.name)
        ? [
            {
              at: each.at,
              detail: `${each.name} maps to more than one selected clause on ${each.mechanism}`,
            },
          ]
        : [],
    ),
  ].toSorted((left, right) => left.at - right.at);
  return first === undefined
    ? { outcome: "ok", value: mapNamesToEngines({ named }) }
    : refused(first.detail);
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

export const versionOneAnsweredFilesOf = (request: {
  readonly names: VersionOneNames;
  readonly records: readonly ExceptionRecord[];
}): readonly AnsweredFile[] =>
  request.records.flatMap((record) => {
    if (record.kind === "clause-wide-carve-out") return [];
    const bindings = request.names.get(record.mechanism);
    if (bindings === undefined) return [];
    return [...bindings].flatMap(([address, clause]) => {
      if (sameClauseAddress({ left: record.clause, right: clause }) !== "same") return [];
      const names = checkNamesOf({ text: address });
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
