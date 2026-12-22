import { z } from "zod";

import type { Result } from "../../../domain/result.ts";
import type { SourceCase } from "../../../domain/rule-set/rule-set-types.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type {
  CheckConformanceFailure,
  CheckRunnerFailures,
} from "../../../domain/runner/conformance-types.ts";
import {
  mapFailureToFailures,
  type RunnerFailures,
  rejectedCall,
  runnerInvalidOutput,
} from "../../../domain/runner/runner-failure.ts";
import type { CheckCaseVerdict } from "../../../domain/runner/runner-result-types.ts";
import {
  createGeneratedReaders,
  mapPairToGeneratedScope,
} from "../../../domain/settings/generated.ts";
import {
  checkCaseVerdictSchema,
  runnerCallResultSchema,
} from "./runner-module/runner-result-schema.ts";

const caseVerdictsResultSchema = runnerCallResultSchema({
  value: z.array(checkCaseVerdictSchema).readonly(),
});

const lineSet = (request: { readonly lines: readonly number[] }): readonly number[] =>
  [...new Set(request.lines)].toSorted((left, right) => left - right);

const verdictsNaming = (request: {
  readonly verdicts: readonly CheckCaseVerdict[];
  readonly binding: CheckBinding;
  readonly caseName: string;
}): readonly CheckCaseVerdict[] =>
  request.verdicts.filter(
    (verdict) => verdict.check === request.binding.address && verdict.caseName === request.caseName,
  );

const unmatchedVerdict = (request: {
  readonly verdicts: readonly CheckCaseVerdict[];
  readonly bindings: readonly CheckBinding[];
  readonly cases: readonly SourceCase[];
}): string | undefined => {
  const missing = request.bindings
    .flatMap((binding) => request.cases.map((sourceCase) => ({ binding, sourceCase })))
    .find(
      ({ binding, sourceCase }) =>
        verdictsNaming({ verdicts: request.verdicts, binding, caseName: sourceCase.name })
          .length !== 1,
    );
  if (missing !== undefined) {
    return `case ${missing.sourceCase.name} has no single verdict for ${missing.binding.address}`;
  }
  const unknown = request.verdicts.find(
    (verdict) =>
      !request.cases.some((sourceCase) => sourceCase.name === verdict.caseName) ||
      !request.bindings.some((binding) => binding.address === verdict.check),
  );
  return unknown === undefined
    ? undefined
    : `a verdict names the unknown case ${unknown.caseName} of ${unknown.check}`;
};

const mapCaseToGeneratedScope = (request: {
  readonly sourceCase: SourceCase;
  readonly binding: CheckBinding;
}): "generated" | "authored" => {
  const { sourceCase, binding } = request;
  return sourceCase.generated === undefined
    ? "authored"
    : mapPairToGeneratedScope({
        readers: createGeneratedReaders({ checks: [binding] }),
        generated: [{ files: [sourceCase.fileName], ...sourceCase.generated }],
        check: binding.address,
        file: sourceCase.fileName,
      });
};

const caseConformance = (request: {
  readonly sourceCase: SourceCase;
  readonly verdicts: readonly CheckCaseVerdict[];
  readonly binding: CheckBinding;
}): readonly CheckConformanceFailure[] => {
  const { sourceCase } = request;
  const expectedLines = lineSet({ lines: sourceCase.expectedLines });
  const flaggedLines =
    mapCaseToGeneratedScope(request) === "generated"
      ? []
      : lineSet({
          lines: verdictsNaming({
            verdicts: request.verdicts,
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

const conformanceOf = (request: {
  readonly returned: unknown;
  readonly cases: readonly SourceCase[];
  readonly bindings: readonly CheckBinding[];
}): Result<readonly CheckConformanceFailure[], RunnerFailures> => {
  const parsed = caseVerdictsResultSchema.safeParse(request.returned);
  if (!parsed.success) {
    return mapFailureToFailures(runnerInvalidOutput({ detail: z.prettifyError(parsed.error) }));
  }
  if (parsed.data.outcome === "failed") {
    return parsed.data;
  }
  const verdicts = parsed.data.value;
  const unmatched = unmatchedVerdict({
    verdicts,
    bindings: request.bindings,
    cases: request.cases,
  });
  if (unmatched !== undefined) {
    return mapFailureToFailures(runnerInvalidOutput({ detail: unmatched }));
  }
  return {
    outcome: "ok",
    value: request.bindings.flatMap((binding) =>
      request.cases.flatMap((sourceCase) => caseConformance({ sourceCase, verdicts, binding })),
    ),
  };
};

type ConformingRunner = {
  readonly conform: (request: {
    readonly bindings: readonly CheckBinding[];
    readonly cases: readonly SourceCase[];
  }) => Promise<unknown>;
};

type ChecksConformance = Result<readonly CheckConformanceFailure[], readonly CheckRunnerFailures[]>;

type AddressGroup = readonly [CheckBinding, ...CheckBinding[]];

const createAddressGroups = (bindings: readonly CheckBinding[]): readonly AddressGroup[] =>
  bindings.reduce<readonly AddressGroup[]>((groups, next) => {
    const open = groups.findIndex((group) =>
      group.every(({ address }) => address !== next.address),
    );
    return open === -1
      ? [...groups, [next]]
      : groups.map((group, index): AddressGroup => (index === open ? [...group, next] : group));
  }, []);

const conformedCall = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly cases: readonly SourceCase[];
  readonly runner: ConformingRunner;
}): Promise<Result<readonly CheckConformanceFailure[], RunnerFailures>> =>
  Promise.resolve()
    .then(() => request.runner.conform({ bindings: request.bindings, cases: request.cases }))
    .then(
      (returned) => conformanceOf({ returned, cases: request.cases, bindings: request.bindings }),
      (thrown: unknown) => mapFailureToFailures(rejectedCall({ thrown })),
    );

const gatheredConformance = (outcomes: readonly ChecksConformance[]): ChecksConformance => {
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

const conformedAlone = async (request: {
  readonly binding: CheckBinding;
  readonly cases: readonly SourceCase[];
  readonly runner: ConformingRunner;
}): Promise<ChecksConformance> => {
  const conformed = await conformedCall({ ...request, bindings: [request.binding] });
  return conformed.outcome === "failed"
    ? {
        outcome: "failed",
        error: [{ checks: [request.binding.address], failures: conformed.error }],
      }
    : conformed;
};

const groupConformance = async (request: {
  readonly group: AddressGroup;
  readonly cases: readonly SourceCase[];
  readonly runner: ConformingRunner;
}): Promise<ChecksConformance> => {
  const [first, ...rest] = request.group;
  if (rest.length === 0) return conformedAlone({ ...request, binding: first });
  const conformed = await conformedCall({ ...request, bindings: request.group });
  if (conformed.outcome === "ok") return conformed;
  const alone = gatheredConformance(
    await Promise.all(request.group.map((binding) => conformedAlone({ ...request, binding }))),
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

export const namedChecksConformance = async (request: {
  readonly bindings: readonly CheckBinding[];
  readonly cases: readonly SourceCase[];
  readonly runner: ConformingRunner;
}): Promise<ChecksConformance> => {
  const conformed = await Promise.all(
    createAddressGroups(request.bindings).map((group) => groupConformance({ ...request, group })),
  );
  return gatheredConformance(conformed);
};

export const namedCheckConformance = (request: {
  readonly binding: CheckBinding;
  readonly cases: readonly SourceCase[];
  readonly runner: ConformingRunner;
}): Promise<Result<readonly CheckConformanceFailure[], RunnerFailures>> =>
  conformedCall({ bindings: [request.binding], cases: request.cases, runner: request.runner });
