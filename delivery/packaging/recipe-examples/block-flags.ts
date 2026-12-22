import { gatheredOutcomes } from "../../../src/domain/gathered-outcomes.ts";
import type { CheckAddressText } from "../../../src/domain/language-layer/check-address-text.ts";
import type { RepoPath } from "../../../src/domain/repository/repo-path-types.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { EngineId } from "../../../src/domain/rule-set/identifier-types.ts";
import type { SourceCase } from "../../../src/domain/rule-set/rule-set-types.ts";
import type { CheckBinding } from "../../../src/domain/runner/check-binding.ts";
import { namedChecksConformance } from "../../../src/infrastructure/engines/protocol/conformance.ts";
import { createBlockName, createBlockText, createTestText } from "./block-text.ts";
import type { BlockFlag, BlockFlagsPort } from "./block-verdicts-port.ts";
import type { ExampleBlock } from "./example-block.ts";

export type ConformingRunner = {
  readonly conform: (request: {
    readonly bindings: readonly CheckBinding[];
    readonly cases: readonly SourceCase[];
  }) => Promise<unknown>;
};

type RunnersByEngine = Readonly<Record<EngineId, ConformingRunner>>;

type CaseForm = "test-body" | "block";

type BindingGroup = {
  readonly engine: EngineId;
  readonly form: CaseForm;
  readonly bindings: readonly CheckBinding[];
};

const ASSERTION_SITE: CheckAddressText = "assertion-outside-a-test-body#assertion-site";

const mapBindingToCaseForm = (binding: CheckBinding): CaseForm =>
  binding.address === ASSERTION_SITE ? "test-body" : "block";

const createBindingGroups = (request: {
  readonly bindings: readonly CheckBinding[];
}): readonly BindingGroup[] =>
  [...Map.groupBy(request.bindings, ({ engine }) => engine)].flatMap(([engine, ofEngine]) =>
    [...Map.groupBy(ofEngine, mapBindingToCaseForm)].map(([form, bindings]) => ({
      engine,
      form,
      bindings,
    })),
  );

const createCase = (request: {
  readonly block: ExampleBlock;
  readonly form: CaseForm;
  readonly blockFile: RepoPath;
}): SourceCase => ({
  name: createBlockName(request),
  fileName: request.blockFile,
  source:
    request.form === "test-body" ? createTestText(request.block) : createBlockText(request.block),
  expectedLines: [],
});

const readFlagsOfGroup = async (request: {
  readonly runners: RunnersByEngine;
  readonly blockFile: RepoPath;
  readonly group: BindingGroup;
  readonly blocks: readonly ExampleBlock[];
}): Promise<Result<readonly BlockFlag[], string>> => {
  const { group, blocks, blockFile } = request;
  const conformed = await namedChecksConformance({
    bindings: group.bindings,
    cases: blocks.map((block) => createCase({ block, form: group.form, blockFile })),
    runner: request.runners[group.engine],
  });
  return conformed.outcome === "failed"
    ? {
        outcome: "failed",
        error: conformed.error
          .flatMap(({ checks, failures }) =>
            failures.map(({ kind }) => `${checks.join(", ")} on ${group.engine}: ${kind}`),
          )
          .join("\n"),
      }
    : {
        outcome: "ok",
        value: conformed.value.flatMap(({ caseName, check, flaggedLines }) =>
          blocks
            .filter((block) => createBlockName({ block }) === caseName)
            .map((block) => ({ block, check, lines: flaggedLines })),
        ),
      };
};

const readFlags = async (request: {
  readonly runners: RunnersByEngine;
  readonly blockFile: RepoPath;
  readonly bindings: readonly CheckBinding[];
  readonly blocks: readonly ExampleBlock[];
}): Promise<Result<readonly BlockFlag[], string>> => {
  const flagged = await Promise.all(
    createBindingGroups(request).map((group) => readFlagsOfGroup({ ...request, group })),
  );
  return gatheredOutcomes({ outcomes: flagged });
};

export const createBlockFlagsPort = (options: {
  readonly runners: RunnersByEngine;
  readonly blockFile: RepoPath;
}): BlockFlagsPort => ({
  read: (request) => readFlags({ ...options, ...request }),
});
