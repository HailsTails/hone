import { gatheredOutcomes } from "../../domain/gathered-outcomes.ts";
import { mapTextToCheckNames } from "../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { isRepoPath } from "../../domain/repository/repo-path.ts";
import type { Result } from "../../domain/result.ts";
import { createTeamRuleSet } from "../../domain/rule-set/rule-set-facts.ts";
import type { RuleSetIdentity } from "../../domain/rule-set/rule-set-identity-types.ts";
import type { TeamRuleSetFault } from "../../domain/rule-set/team-rule-set-fault.ts";
import type { ConformanceSetupProblem } from "../../domain/runner/conformance-setup-problem-types.ts";
import { casesByEdition } from "../../domain/runner/edition-runs.ts";
import type { NamedConformancePort } from "../ports/engine/engine-port.ts";
import type { RunnerLocation } from "../ports/engine/runner-location.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import type {
  NamedCheckExamples,
  NamedCheckExamplesRepository,
} from "../ports/rule-set/named-check-examples.ts";
import type {
  CheckConformanceFailure,
  CheckRequest,
  CheckUnderTest,
  TeamRuleSetUnderTest,
} from "./conformance-testing-types.ts";
import { createCaseUnderTest } from "./create-case-under-test.ts";
import { createCheckBinding } from "./create-check-binding.ts";

type ExamplesRequest = CheckRequest & {
  readonly installRoot: RunnerLocation["installRoot"];
  readonly path: Pick<PathPort, "resolve">;
  readonly examples: NamedCheckExamplesRepository;
};

type PlacedRuleSet = { readonly identity: RuleSetIdentity; readonly root: AbsolutePath };

type ExamplesRead = NamedCheckExamples & { readonly ruleSet: RuleSetIdentity };

const mapTeamRuleSetToPlacedRuleSet = (request: {
  readonly ruleSet: TeamRuleSetUnderTest;
  readonly path: Pick<PathPort, "resolve">;
}): Result<PlacedRuleSet, TeamRuleSetFault> => {
  const { name, root } = request.ruleSet;
  const identity = createTeamRuleSet({ name });
  if (identity === undefined) {
    return { outcome: "failed", error: { kind: "name-refused", name } };
  }
  if (!isRepoPath(root)) {
    return { outcome: "failed", error: { kind: "root-outside-repository", name, root } };
  }
  const resolved = request.path.resolve({ path: root });
  return resolved.outcome === "failed"
    ? { outcome: "failed", error: { kind: "root-unresolved", name, root } }
    : { outcome: "ok", value: { identity, root: resolved.value } };
};

const mapRuleSetToPlacedRuleSet = (
  request: ExamplesRequest,
): Result<PlacedRuleSet, ConformanceSetupProblem> => {
  if (typeof request.ruleSet !== "object") {
    return { outcome: "ok", value: { identity: request.ruleSet, root: request.installRoot } };
  }
  const placed = mapTeamRuleSetToPlacedRuleSet({ ruleSet: request.ruleSet, path: request.path });
  return placed.outcome === "ok"
    ? placed
    : {
        outcome: "failed",
        error: { kind: "rule-set-invalid", fault: placed.error },
      };
};

const readExamples = (request: ExamplesRequest): Result<ExamplesRead, ConformanceSetupProblem> => {
  const names = mapTextToCheckNames({ text: request.check });
  if (names === undefined) {
    return { outcome: "failed", error: { kind: "address-invalid", check: request.check } };
  }
  const placed = mapRuleSetToPlacedRuleSet(request);
  if (placed.outcome === "failed") return placed;
  const read = request.examples.read({
    installRoot: request.installRoot,
    ruleSetRoot: placed.value.root,
    check: names,
    engine: request.engine,
  });
  if (read.outcome === "ok") {
    return { outcome: "ok", value: { ...read.value, ruleSet: placed.value.identity } };
  }
  return {
    outcome: "failed",
    error:
      read.error.kind === "check-missing"
        ? { kind: "check-missing", failure: read.error }
        : { kind: "rule-set-unloadable", failure: read.error },
  };
};

export const readCheckUnderTest = (
  request: ExamplesRequest,
): Result<CheckUnderTest, ConformanceSetupProblem> => {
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
): Promise<Result<readonly CheckConformanceFailure[], ConformanceSetupProblem>> => {
  const read = readExamples(request);
  if (read.outcome === "failed") return read;

  const mechanism = request.engine;
  const runner = await request.enginePort.load({ ...request, mechanism });
  if (runner.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "runner-unloadable", failure: runner.error },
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
        error: { kind: "runner-refused", engine: mechanism, failures: conformed.error },
      };
};

export const createRepoPath = (request: {
  readonly file: string;
}): Result<RepoPath, ConformanceSetupProblem> =>
  isRepoPath(request.file)
    ? { outcome: "ok", value: request.file }
    : { outcome: "failed", error: { kind: "file-invalid", file: request.file } };
