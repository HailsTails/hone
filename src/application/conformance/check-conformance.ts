import { gatheredOutcomes } from "../../domain/gathered-outcomes.ts";
import { mapTextToCheckNames } from "../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import { isRepoPath } from "../../domain/repository/repo-path.ts";
import type { Result } from "../../domain/result.ts";
import type { RuleSetIdentity } from "../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import {
  createTeamRuleSet,
  RULE_SET_SUFFIX_SEPARATOR,
} from "../../domain/rule-set/rule-set-facts.ts";
import { casesByEdition } from "../../domain/runner/edition-runs.ts";
import type { NamedConformancePort } from "../ports/engine/engine-port.ts";
import type { RunnerLocation } from "../ports/engine/runner-location.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import type { LoadFailureDetail } from "../ports/report/load-failure-detail.ts";
import type {
  NamedCheckExamples,
  NamedCheckExamplesRepository,
} from "../ports/rule-set/named-check-examples.ts";
import type {
  CheckConformanceFailure,
  CheckRequest,
  CheckUnderTest,
  ConformanceSetupFailure,
  CreateRepoPath,
  TeamRuleSetUnderTest,
} from "./conformance-testing-types.ts";
import { createCaseUnderTest } from "./create-case-under-test.ts";
import { createCheckBinding } from "./create-check-binding.ts";

type ExamplesRequest = CheckRequest & {
  readonly installRoot: RunnerLocation["installRoot"];
  readonly path: Pick<PathPort, "resolve">;
  readonly examples: NamedCheckExamplesRepository;
  readonly mapLoadFailureToDetail: LoadFailureDetail;
};

type PlacedRuleSet = { readonly identity: RuleSetIdentity; readonly root: AbsolutePath };

type ExamplesRead = NamedCheckExamples & { readonly ruleSet: RuleSetIdentity };

const createRuleSetInvalid = (request: {
  readonly detail: string;
}): Result<never, ConformanceSetupFailure> => ({
  outcome: "failed",
  error: { kind: "rule-set-invalid", detail: request.detail },
});

const mapTeamRuleSetToPlacedRuleSet = (request: {
  readonly ruleSet: TeamRuleSetUnderTest;
  readonly path: Pick<PathPort, "resolve">;
}): Result<PlacedRuleSet, ConformanceSetupFailure> => {
  const { name, root } = request.ruleSet;
  const identity = createTeamRuleSet({ name });
  if (identity === undefined) {
    return createRuleSetInvalid({
      detail: `${name} is not a team rule set name: use lower-case letters, digits and hyphens, and neither ${TOOL_RULE_SET} nor a name starting ${TOOL_RULE_SET}${RULE_SET_SUFFIX_SEPARATOR}`,
    });
  }
  if (!isRepoPath(root)) {
    return createRuleSetInvalid({
      detail: `the root ${root} of rule set ${name} is not a path inside the repository`,
    });
  }
  const resolved = request.path.resolve({ path: root });
  return resolved.outcome === "failed"
    ? createRuleSetInvalid({
        detail: `the root ${root} of rule set ${name} does not resolve, because the working directory cannot be used`,
      })
    : { outcome: "ok", value: { identity, root: resolved.value } };
};

const mapRuleSetToPlacedRuleSet = (
  request: ExamplesRequest,
): Result<PlacedRuleSet, ConformanceSetupFailure> =>
  typeof request.ruleSet === "object"
    ? mapTeamRuleSetToPlacedRuleSet({ ruleSet: request.ruleSet, path: request.path })
    : { outcome: "ok", value: { identity: request.ruleSet, root: request.installRoot } };

const readExamples = (request: ExamplesRequest): Result<ExamplesRead, ConformanceSetupFailure> => {
  if (mapTextToCheckNames({ text: request.check }) === undefined) {
    return { outcome: "failed", error: { kind: "address-invalid", detail: request.check } };
  }
  const placed = mapRuleSetToPlacedRuleSet(request);
  if (placed.outcome === "failed") return placed;
  const read = request.examples.read({
    installRoot: request.installRoot,
    ruleSetRoot: placed.value.root,
    check: request.check,
    engine: request.engine,
  });
  if (read.outcome === "ok") {
    return { outcome: "ok", value: { ...read.value, ruleSet: placed.value.identity } };
  }
  return {
    outcome: "failed",
    error: {
      kind: read.error.kind === "piece-missing" ? "check-missing" : "rule-set-unloadable",
      detail: request.mapLoadFailureToDetail({ failure: read.error }),
    },
  };
};

export const readCheckUnderTest = (
  request: ExamplesRequest,
): Result<CheckUnderTest, ConformanceSetupFailure> => {
  const read = readExamples(request);
  if (read.outcome === "failed") {
    return read;
  }
  const { ruleSet, check, engine } = request;
  const { piece, examples } = read.value;
  const binding = createCheckBinding({
    check,
    ruleSet: read.value.ruleSet,
    engine,
    piece,
    edition: piece.editions.default,
  });
  return {
    outcome: "ok",
    value: {
      ruleSet,
      check,
      engine,
      binding,
      examples: examples.map((example) =>
        createCaseUnderTest({ example, defaultEdition: binding.edition }),
      ),
    },
  };
};

export const runCheckConformance = async (
  request: ExamplesRequest &
    Omit<RunnerLocation, "mechanism" | "path"> & {
      readonly path: Pick<PathPort, "join" | "resolve">;
      readonly enginePort: NamedConformancePort;
    },
): Promise<Result<readonly CheckConformanceFailure[], ConformanceSetupFailure>> => {
  const read = readExamples(request);
  if (read.outcome === "failed") return read;

  const mechanism = request.engine;
  const runner = await request.enginePort.load({ ...request, mechanism });
  if (runner.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "runner-unloadable",
        detail: request.mapLoadFailureToDetail({ failure: runner.error }),
      },
    };
  }
  const { piece, examples, ruleSet } = read.value;
  const conformed = gatheredOutcomes({
    outcomes: await Promise.all(
      casesByEdition({ cases: examples, defaultEdition: piece.editions.default }).map(
        ({ edition, cases }) =>
          request.enginePort.conform({
            binding: createCheckBinding({
              check: request.check,
              ruleSet,
              engine: mechanism,
              piece,
              edition,
            }),
            cases,
            runner: runner.value,
          }),
      ),
    ),
  });
  return conformed.outcome === "ok"
    ? conformed
    : {
        outcome: "failed",
        error: {
          kind: "runner-refused",
          detail: request.mapLoadFailureToDetail({
            failure: { kind: "runner-failed", mechanism, failures: conformed.error },
          }),
        },
      };
};

export const createRepoPath: CreateRepoPath = ({ file }) =>
  isRepoPath(file)
    ? { outcome: "ok", value: file }
    : { outcome: "failed", error: { kind: "file-invalid", detail: file } };
