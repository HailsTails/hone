import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type { NamedEngineRun } from "../../ports/engine/engine-run.ts";
import { mapRunToGeneratedScope } from "./generated-scope.ts";

const EMPTY_RUN: NamedEngineRun = {
  mechanism: "walker",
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
    const client = createRepoPath("src/generated/client.ts");
    assert(client.outcome === "ok");
    const order = createRepoPath("src/order.ts");
    assert(order.outcome === "ok");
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
    const run: NamedEngineRun = {
      ...EMPTY_RUN,
      hits: [
        {
          check: reading.address,
          ruleSet: TOOL_RULE_SET,
          file: client.value,
          anchor,
          snippet: "a_b",
        },
        {
          check: reading.address,
          ruleSet: TOOL_RULE_SET,
          file: order.value,
          anchor,
          snippet: "c_d",
        },
        {
          check: other.address,
          ruleSet: TOOL_RULE_SET,
          file: client.value,
          anchor,
          snippet: "any",
        },
      ],
      measured: [
        { check: reading.address, file: client.value, ruleSet: TOOL_RULE_SET },
        { check: reading.address, file: order.value, ruleSet: TOOL_RULE_SET },
        { check: other.address, file: client.value, ruleSet: TOOL_RULE_SET },
      ],
    };

    const scoped = mapRunToGeneratedScope({
      run,
      requested: {
        bindings: [reading, other],
        generated: [{ files: ["src/generated/**"], outsideParty: "openapi" }],
      },
    });

    expect(scoped).toEqual({
      ...EMPTY_RUN,
      hits: [
        {
          check: reading.address,
          ruleSet: TOOL_RULE_SET,
          file: order.value,
          anchor,
          snippet: "c_d",
        },
        {
          check: other.address,
          ruleSet: TOOL_RULE_SET,
          file: client.value,
          anchor,
          snippet: "any",
        },
      ],
      measured: [
        { check: reading.address, file: order.value, ruleSet: TOOL_RULE_SET },
        { check: other.address, file: client.value, ruleSet: TOOL_RULE_SET },
      ],
      coverage: {
        kind: "scoped",
        candidateFiles: [],
        inapplicable: [{ check: reading.address, file: client.value, ruleSet: TOOL_RULE_SET }],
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
        bindings: [reading],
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
      requested: { bindings: [reading], generated: [] },
    });

    expect(scoped).toEqual(run);
  });
});
