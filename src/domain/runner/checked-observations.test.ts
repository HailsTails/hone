import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import { areRepoPaths } from "../repository/repo-paths.ts";
import { createEdition } from "../rule-set/create-edition.ts";
import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import type { CheckBinding } from "./check-binding.ts";
import type { CheckHit, CheckMeasurement, CheckNativeException } from "./check-observations.ts";
import { createBoundObservations } from "./checked-observations.ts";
import type { FilesWithoutTypes } from "./checks-run-report.ts";

const BINDING = {
  address: "rebinding#test-body",
  ruleSet: "hone",
  anchor: { kind: "file" },
  settingValues: {},
  engine: "walker",
  settings: {},
  pieceRoot: "/install/test-body",
} satisfies Omit<CheckBinding, "edition">;

const NOTHING_REPORTED = { hits: [], measured: [], inapplicable: [], nativeExceptions: [] };

describe("createBoundObservations", () => {
  it("keeps the selected rule-set owner of hits, pairs and inline exceptions", () => {
    const file = createRepoPath("src/sample.ts");
    assert(file.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const ruleSet = { name: acme.value };
    const requested = {
      files: [file.value],
      vendoredPaths: [],
      bindings: [{ ...BINDING, ruleSet, edition: edition.value }],
    };
    const hit: CheckHit = {
      check: BINDING.address,
      file: file.value,
      anchor: { line: 1, column: 0 },
      snippet: "let sample = 1",
    };
    const inline: CheckNativeException = {
      kind: "inline-disable",
      check: BINDING.address,
      file: file.value,
      line: 2,
      text: "// eslint-disable-next-line acme/rule",
      reach: "one-check",
      extent: "lines",
    };
    const report = {
      hits: [hit],
      measured: [{ check: BINDING.address, file: file.value }],
      nativeExceptions: [inline],
      inapplicable: [{ check: BINDING.address, file: file.value }],
    };

    const observed = createBoundObservations({ requested, report });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [{ ...hit, ruleSet }],
        measured: [{ check: BINDING.address, file: file.value, ruleSet }],
        inapplicable: [{ check: BINDING.address, file: file.value, ruleSet }],
        nativeExceptions: [{ ...inline, ruleSet }],
      },
    });
  });

  it("keeps the rule-set owner of a check whose tsconfig leaves options off, and the other reasons as they are", () => {
    const tsconfig = createRepoPath("web/tsconfig.json");
    assert(tsconfig.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const ruleSet = { name: acme.value };
    const requested = {
      files: [],
      vendoredPaths: [],
      bindings: [{ ...BINDING, ruleSet, edition: edition.value }],
    };
    const stopped: FilesWithoutTypes = {
      reason: "program-failed",
      stop: {
        kind: "oxlint-said",
        said: [{ kind: "parser-text", parser: "oxlint", text: "out of memory" }],
      },
      files: 2,
    };
    const loose: FilesWithoutTypes = {
      reason: "options-off",
      check: BINDING.address,
      tsconfig: tsconfig.value,
      options: ["strictNullChecks"],
      files: 3,
    };

    const checked = createBoundObservations({
      requested,
      report: { ...NOTHING_REPORTED, withoutTypes: [stopped, loose] },
    });

    expect(checked).toEqual({
      outcome: "ok",
      value: { ...NOTHING_REPORTED, withoutTypes: [stopped, { ...loose, ruleSet }] },
    });
  });

  it("refuses options left off for a check the request did not hold", () => {
    const tsconfig = createRepoPath("web/tsconfig.json");
    assert(tsconfig.outcome === "ok");
    const loose: FilesWithoutTypes = {
      reason: "options-off",
      check: BINDING.address,
      tsconfig: tsconfig.value,
      options: ["strictNullChecks"],
      files: 3,
    };

    const checked = createBoundObservations({
      requested: { files: [], vendoredPaths: [], bindings: [] },
      report: { ...NOTHING_REPORTED, withoutTypes: [loose] },
    });

    expect(checked).toEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid-output",
        detail: { kind: "options-off-not-requested", check: BINDING.address },
      },
    });
  });

  it("refuses a measurement on an unrequested file", () => {
    const file = createRepoPath("src/sample.ts");
    assert(file.outcome === "ok");
    const other = createRepoPath("other.ts");
    assert(other.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const requested = {
      files: [file.value],
      vendoredPaths: [],
      bindings: [{ ...BINDING, edition: edition.value }],
    };
    const measured: CheckMeasurement[] = [{ check: BINDING.address, file: other.value }];

    const checked = createBoundObservations({
      requested,
      report: { hits: [], measured, nativeExceptions: [], inapplicable: [] },
    });

    expect(checked).toEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid-output",
        detail: {
          kind: "pair-not-requested",
          observed: "measured",
          check: "rebinding#test-body",
          file: "other.ts",
        },
      },
    });
  });

  it("accepts a hit on a changed vendored path from a check that reads vendored", () => {
    const paths = { file: "src/sample.ts", removed: "vendor/acme/client.ts" };
    assert(areRepoPaths(paths));
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const hit: CheckHit = {
      check: BINDING.address,
      file: paths.removed,
      anchor: { line: 1, column: 0 },
      snippet: paths.removed,
    };

    const checked = createBoundObservations({
      requested: {
        files: [paths.file],
        vendoredPaths: [paths.removed],
        bindings: [{ ...BINDING, edition: edition.value, conventions: ["vendored"] }],
      },
      report: { ...NOTHING_REPORTED, hits: [hit] },
    });

    expect(checked).toEqual({
      outcome: "ok",
      value: { ...NOTHING_REPORTED, hits: [{ ...hit, ruleSet: "hone" }] },
    });
  });

  it.each([
    {
      hit: "a changed vendored path from a check that does not read vendored",
      reported: "vendor/acme/client.ts",
      conventions: ["generated"],
    },
    {
      hit: "a path that is neither checked nor changed from a check that reads vendored",
      reported: "vendor/acme/untouched.ts",
      conventions: ["vendored"],
    },
  ] as const)("refuses a hit on $hit", ({ reported, conventions }) => {
    const paths = { file: "src/sample.ts", removed: "vendor/acme/client.ts", reported };
    assert(areRepoPaths(paths));
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const refused: CheckHit = {
      check: BINDING.address,
      file: paths.reported,
      anchor: { line: 1, column: 0 },
      snippet: paths.reported,
    };

    const checked = createBoundObservations({
      requested: {
        files: [paths.file],
        vendoredPaths: [paths.removed],
        bindings: [{ ...BINDING, edition: edition.value, conventions }],
      },
      report: { ...NOTHING_REPORTED, hits: [refused] },
    });

    expect(checked).toHaveProperty("error.detail", {
      kind: "pair-not-requested",
      observed: "hit",
      check: BINDING.address,
      file: paths.reported,
    });
  });

  it("refuses a hit on an unrequested file", () => {
    const paths = { file: "src/sample.ts", beside: "beside.ts" };
    assert(areRepoPaths(paths));
    const { file, beside } = paths;
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const requested = {
      files: [file],
      vendoredPaths: [],
      bindings: [{ ...BINDING, edition: edition.value }],
    };
    const hits: CheckHit[] = [
      {
        check: BINDING.address,
        file: beside,
        anchor: { line: 1, column: 0 },
        snippet: "let beside = 1",
      },
    ];

    const checked = createBoundObservations({
      requested,
      report: { hits, measured: [], nativeExceptions: [], inapplicable: [] },
    });

    expect(checked).toEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid-output",
        detail: {
          kind: "pair-not-requested",
          observed: "hit",
          check: "rebinding#test-body",
          file: "beside.ts",
        },
      },
    });
  });

  it("refuses an exception on another check from the same implementation", () => {
    const file = createRepoPath("src/sample.ts");
    assert(file.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const requested = {
      files: [file.value],
      vendoredPaths: [],
      bindings: [{ ...BINDING, edition: edition.value }],
    };
    const nativeExceptions: CheckNativeException[] = [
      { kind: "ignore", check: "branch-in-a-test#test-body", file: file.value },
    ];

    const checked = createBoundObservations({
      requested,
      report: { hits: [], measured: [], nativeExceptions, inapplicable: [] },
    });

    expect(checked).toEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid-output",
        detail: { kind: "exception-not-requested", check: "branch-in-a-test#test-body" },
      },
    });
  });
});

it("refuses an applicability claim outside the requested files", () => {
  const file = createRepoPath("src/sample.ts");
  assert(file.outcome === "ok");
  const outside = createRepoPath("outside.ts");
  assert(outside.outcome === "ok");
  const edition = createEdition("1");
  assert(edition.outcome === "ok");
  const requested = {
    files: [file.value],
    vendoredPaths: [],
    bindings: [{ ...BINDING, edition: edition.value }],
  };
  const report = {
    hits: [],
    nativeExceptions: [],
    measured: [],
    inapplicable: [{ check: BINDING.address, file: outside.value }],
  };

  const checked = createBoundObservations({ requested, report });

  expect(checked).toEqual({
    outcome: "failed",
    error: {
      kind: "runner-invalid-output",
      detail: {
        kind: "pair-not-requested",
        observed: "inapplicable",
        check: "rebinding#test-body",
        file: "outside.ts",
      },
    },
  });
});
