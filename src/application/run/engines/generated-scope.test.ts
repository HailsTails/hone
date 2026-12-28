import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type { BoundCheckMeasurement } from "../../../domain/runner/check-observations.ts";
import type { NamedEngineRun } from "../../ports/engine/engine-run.ts";
import { mapRunToGeneratedScope } from "./generated-scope.ts";

const EMPTY_RUN: NamedEngineRun = {
  engine: "walker",
  coverableKinds: [],
  projection: "none",
  coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  hits: [],
  nativeExceptions: [],
  measured: [],
};

const NAMING_BINDING = {
  address: "name-off-its-casing#naming-convention",
  ruleSet: TOOL_RULE_SET,
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/name-off-its-casing/naming-convention",
  settings: { module: "naming-convention.ts" },
  settingValues: {},
} satisfies Omit<CheckBinding, "edition">;

describe("mapRunToGeneratedScope", () => {
  it("makes a generated file inapplicable to a check that reads generated, keeping authored files and other checks", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repoPaths = { client: "src/generated/client.ts", order: "src/order.ts" };
    assert(areRepoPaths(repoPaths));
    const { client, order } = repoPaths;
    const reading: CheckBinding = {
      ...NAMING_BINDING,
      conventions: ["generated"],
      edition: firstEdition.value,
    };
    const other: CheckBinding = {
      ...NAMING_BINDING,
      address: "untyped-value#explicit-any",
      pieceRoot: "/install/untyped-value/explicit-any",
      edition: firstEdition.value,
    };
    const anchor = { line: 1, column: 0 };
    const ruleSet = TOOL_RULE_SET;
    const generatedNaming: BoundCheckMeasurement = {
      check: reading.address,
      file: client,
      ruleSet,
    };
    const authoredNaming: BoundCheckMeasurement = { check: reading.address, file: order, ruleSet };
    const otherCheck: BoundCheckMeasurement = { check: other.address, file: client, ruleSet };
    const run: NamedEngineRun = {
      ...EMPTY_RUN,
      hits: [
        { ...generatedNaming, anchor, snippet: "a_b" },
        { ...authoredNaming, anchor, snippet: "c_d" },
        { ...otherCheck, anchor, snippet: "any" },
      ],
      measured: [generatedNaming, authoredNaming, otherCheck],
    };

    const scoped = mapRunToGeneratedScope({
      run,
      requested: {
        judged: [
          { binding: reading, files: [client, order] },
          { binding: other, files: [client, order] },
        ],
        generated: [{ files: ["src/generated/**"], outsideParty: "openapi" }],
      },
    });

    expect(scoped).toEqual({
      ...EMPTY_RUN,
      hits: [
        { check: reading.address, ruleSet, file: order, anchor, snippet: "c_d" },
        { check: other.address, ruleSet, file: client, anchor, snippet: "any" },
      ],
      measured: [
        { check: reading.address, file: order, ruleSet: TOOL_RULE_SET },
        { check: other.address, file: client, ruleSet: TOOL_RULE_SET },
      ],
      coverage: {
        kind: "scoped",
        candidateFiles: [],
        inapplicable: [{ check: reading.address, file: client, ruleSet: TOOL_RULE_SET }],
      },
    });
  });

  it("drops a reading check's native exceptions in a generated file, keeping the rest", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const client = createRepoPath("src/generated/client.ts");
    assert(client.outcome === "ok");
    const order = createRepoPath("src/order.ts");
    assert(order.outcome === "ok");
    const manifest = createRepoPath("package.json");
    assert(manifest.outcome === "ok");
    const reading: CheckBinding = {
      ...NAMING_BINDING,
      conventions: ["generated"],
      edition: firstEdition.value,
    };
    const option = {
      kind: "command-line-option",
      check: reading.address,
      ruleSet: TOOL_RULE_SET,
      location: manifest.value,
      script: "lint",
      option: "--quiet",
      cause: { kind: "weakens-run" },
    } as const;
    const kept = {
      kind: "ignore",
      check: reading.address,
      ruleSet: TOOL_RULE_SET,
      file: order.value,
    } as const;
    const run: NamedEngineRun = {
      ...EMPTY_RUN,
      nativeExceptions: [
        { kind: "ignore", check: reading.address, ruleSet: TOOL_RULE_SET, file: client.value },
        kept,
        option,
      ],
    };

    const scoped = mapRunToGeneratedScope({
      run,
      requested: {
        judged: [{ binding: reading, files: [client.value, order.value] }],
        generated: [{ files: ["src/generated/**"], outsideParty: "openapi" }],
      },
    });

    expect(scoped).toEqual({ ...EMPTY_RUN, nativeExceptions: [kept, option] });
  });

  it("keeps a run unchanged when nothing is declared generated", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const client = createRepoPath("src/generated/client.ts");
    assert(client.outcome === "ok");
    const reading: CheckBinding = {
      ...NAMING_BINDING,
      conventions: ["generated"],
      edition: firstEdition.value,
    };
    const run: NamedEngineRun = {
      ...EMPTY_RUN,
      measured: [{ check: reading.address, file: client.value, ruleSet: TOOL_RULE_SET }],
    };

    const scoped = mapRunToGeneratedScope({
      run,
      requested: { judged: [{ binding: reading, files: [client.value] }], generated: [] },
    });

    expect(scoped).toEqual(run);
  });
});
