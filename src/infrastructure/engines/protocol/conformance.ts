import { z } from "zod";

import type { Result } from "../../../domain/result.ts";
import type { SourceCase } from "../../../domain/rule-set/rule-set-types.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import { type ConformBatch, createConformBatches } from "../../../domain/runner/conform-batches.ts";
import type {
  CheckConformanceFailure,
  CheckRunnerFailures,
} from "../../../domain/runner/conformance-types.ts";
import {
  createInvalidOutputFailure,
  createRejectedCallFailure,
  mapFailureToFailures,
  type RunnerFailures,
} from "../../../domain/runner/runner-failure.ts";
import type { RunnerOutputFault } from "../../../domain/runner/runner-output-fault.ts";
import type { CheckCaseVerdict } from "../../../domain/runner/runner-result-types.ts";
import { createConventionReaders } from "../../../domain/settings/checks-reading-convention.ts";
import { mapPairToGeneratedScope } from "../../../domain/settings/generated.ts";
import { readDocumentFields } from "../../content-files/document-fields.ts";
import {
  checkCaseVerdictSchema,
  createRunnerCallResultSchema,
} from "./runner-module/runner-result-schema.ts";

const caseVerdictsResultSchema = createRunnerCallResultSchema({
  value: z.array(checkCaseVerdictSchema).readonly(),
});

const lineSet = (request: { readonly lines: readonly number[] }): readonly number[] =>
  [...new Set(request.lines)].toSorted((left, right) => left - right);

type VerdictGroups = ReadonlyMap<string, ReadonlyMap<string, readonly CheckCaseVerdict[]>>;

const createVerdictGroups = (request: {
  readonly verdicts: readonly CheckCaseVerdict[];
}): VerdictGroups =>
  new Map(
    [...Map.groupBy(request.verdicts, (verdict) => verdict.check)].map(([check, verdicts]) => [
      check,
      Map.groupBy(verdicts, (verdict) => verdict.caseName),
    ]),
  );

const listCaseVerdicts = (request: {
  readonly groups: VerdictGroups;
  readonly binding: CheckBinding;
  readonly caseName: string;
}): readonly CheckCaseVerdict[] =>
  request.groups.get(request.binding.address)?.get(request.caseName) ?? [];

const findVerdictFault = (request: {
  readonly verdicts: readonly CheckCaseVerdict[];
  readonly groups: VerdictGroups;
  readonly bindings: readonly CheckBinding[];
  readonly cases: readonly SourceCase[];
}): RunnerOutputFault | undefined => {
  const missing = request.bindings
    .flatMap((binding) => request.cases.map((sourceCase) => ({ binding, sourceCase })))
    .find(
      ({ binding, sourceCase }) =>
        listCaseVerdicts({ groups: request.groups, binding, caseName: sourceCase.name }).length !==
        1,
    );
  if (missing !== undefined) {
    return {
      kind: "case-without-one-verdict",
      check: missing.binding.address,
      caseName: missing.sourceCase.name,
    };
  }
  const caseNames = new Set(request.cases.map((sourceCase) => sourceCase.name));
  const addresses = new Set(request.bindings.map((binding) => binding.address));
  const unknown = request.verdicts.find(
    (verdict) => !caseNames.has(verdict.caseName) || !addresses.has(verdict.check),
  );
  return unknown === undefined
    ? undefined
    : { kind: "verdict-on-unknown-case", check: unknown.check, caseName: unknown.caseName };
};

const mapCaseToGeneratedScope = (request: {
  readonly sourceCase: SourceCase;
  readonly binding: CheckBinding;
}): "generated" | "authored" => {
  const { sourceCase, binding } = request;
  return sourceCase.generated === undefined
    ? "authored"
    : mapPairToGeneratedScope({
        readers: createConventionReaders({ convention: "generated", checks: [binding] }),
        generated: [{ files: [sourceCase.fileName], ...sourceCase.generated }],
        check: binding.address,
        file: sourceCase.fileName,
      });
};

const mapCaseToConformanceFailures = (request: {
  readonly sourceCase: SourceCase;
  readonly groups: VerdictGroups;
  readonly binding: CheckBinding;
}): readonly CheckConformanceFailure[] => {
  const { sourceCase } = request;
  const expectedLines = lineSet({ lines: sourceCase.expectedLines });
  const flaggedLines =
    mapCaseToGeneratedScope(request) === "generated"
      ? []
      : lineSet({
          lines: listCaseVerdicts({
            groups: request.groups,
            binding: request.binding,
            caseName: sourceCase.name,
          }).flatMap((verdict) => verdict.flaggedLines),
        });
  if (expectedLines.join(" ") === flaggedLines.join(" ")) {
    return [];
  }
  return [
    { check: request.binding.address, caseName: sourceCase.name, expectedLines, flaggedLines },
  ];
};

const mapReturnedToConformance = (request: {
  readonly returned: unknown;
  readonly cases: readonly SourceCase[];
  readonly bindings: readonly CheckBinding[];
}): Result<readonly CheckConformanceFailure[], RunnerFailures> => {
  const read = readDocumentFields({ schema: caseVerdictsResultSchema, document: request.returned });
  if (read.outcome === "failed") {
    return mapFailureToFailures(
      createInvalidOutputFailure({ fault: { kind: "output-refused", fields: read.error } }),
    );
  }
  if (read.value.outcome === "failed") {
    return read.value;
  }
  const verdicts = read.value.value;
  const groups = createVerdictGroups({ verdicts });
  const fault = findVerdictFault({
    verdicts,
    groups,
    bindings: request.bindings,
    cases: request.cases,
  });
  if (fault !== undefined) {
    return mapFailureToFailures(createInvalidOutputFailure({ fault }));
  }
  return {
    outcome: "ok",
    value: request.bindings.flatMap((binding) =>
      request.cases.flatMap((sourceCase) =>
        mapCaseToConformanceFailures({ sourceCase, groups, binding }),
      ),
    ),
  };
};

export type ConformingRunner = {
  readonly conform: (request: {
    readonly bindings: readonly CheckBinding[];
    readonly cases: readonly SourceCase[];
  }) => Promise<unknown>;
};

type ChecksConformance = Result<readonly CheckConformanceFailure[], readonly CheckRunnerFailures[]>;

const runConformCall = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly cases: readonly SourceCase[];
  readonly runner: ConformingRunner;
}): Promise<Result<readonly CheckConformanceFailure[], RunnerFailures>> =>
  Promise.resolve()
    .then(() => request.runner.conform({ bindings: request.bindings, cases: request.cases }))
    .then(
      (returned) =>
        mapReturnedToConformance({ returned, cases: request.cases, bindings: request.bindings }),
      (thrown: unknown) => mapFailureToFailures(createRejectedCallFailure({ thrown })),
    );

const mapOutcomesToConformance = (outcomes: readonly ChecksConformance[]): ChecksConformance => {
  const failures = outcomes.flatMap((outcome) =>
    outcome.outcome === "failed" ? outcome.error : [],
  );
  return failures.length > 0
    ? { outcome: "failed", error: failures }
    : {
        outcome: "ok",
        value: outcomes.flatMap((outcome) => (outcome.outcome === "ok" ? outcome.value : [])),
      };
};

const runConformOnBinding = async (request: {
  readonly binding: CheckBinding;
  readonly cases: readonly SourceCase[];
  readonly runner: ConformingRunner;
}): Promise<ChecksConformance> => {
  const conformed = await runConformCall({ ...request, bindings: [request.binding] });
  return conformed.outcome === "failed"
    ? {
        outcome: "failed",
        error: [{ checks: [request.binding.address], failures: conformed.error }],
      }
    : conformed;
};

const runConformOnGroup = async (request: {
  readonly group: ConformBatch<CheckBinding>;
  readonly cases: readonly SourceCase[];
  readonly runner: ConformingRunner;
}): Promise<ChecksConformance> => {
  const [first, ...rest] = request.group;
  if (rest.length === 0) return runConformOnBinding({ ...request, binding: first });
  const conformed = await runConformCall({ ...request, bindings: request.group });
  if (conformed.outcome === "ok") return conformed;
  const alone = mapOutcomesToConformance(
    await Promise.all(request.group.map((binding) => runConformOnBinding({ ...request, binding }))),
  );
  return alone.outcome === "failed"
    ? alone
    : {
        outcome: "failed",
        error: [
          {
            checks: [first.address, ...rest.map(({ address }) => address)],
            failures: conformed.error,
          },
        ],
      };
};

export const runChecksConformance = async (request: {
  readonly bindings: readonly CheckBinding[];
  readonly cases: readonly SourceCase[];
  readonly runner: ConformingRunner;
}): Promise<ChecksConformance> => {
  const conformed = await Promise.all(
    createConformBatches({ checks: request.bindings, key: ({ address }) => address }).map((group) =>
      runConformOnGroup({ ...request, group }),
    ),
  );
  return mapOutcomesToConformance(conformed);
};

export const runBindingConformance = (request: {
  readonly binding: CheckBinding;
  readonly cases: readonly SourceCase[];
  readonly runner: ConformingRunner;
}): Promise<Result<readonly CheckConformanceFailure[], RunnerFailures>> =>
  runConformCall({ bindings: [request.binding], cases: request.cases, runner: request.runner });
