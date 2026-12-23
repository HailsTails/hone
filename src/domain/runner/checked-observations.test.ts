import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import { createEdition } from "../rule-set/create-edition.ts";
import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { everyOk } from "../settings/every-ok.ts";
import type { CheckBinding } from "./check-binding.ts";
import type { CheckHit, CheckMeasurement, CheckNativeException } from "./check-observations.ts";
import { createBoundObservations } from "./checked-observations.ts";

const BINDING = {
  address: "rebinding#test-body",
  ruleSet: "hone",
  anchor: { kind: "file" },
  settingValues: {},
  engine: "walker",
  settings: {},
  pieceRoot: "/install/test-body",
} satisfies Omit<CheckBinding, "edition">;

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

  it("refuses a measurement on an unrequested file", () => {
    const paths = everyOk({
      entries: ["src/sample.ts", "other.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [file, other] = paths.value;
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const requested = { files: [file], bindings: [{ ...BINDING, edition: edition.value }] };
    const measured: CheckMeasurement[] = [{ check: BINDING.address, file: other }];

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

  it("refuses a hit on an unrequested file", () => {
    const paths = everyOk({
      entries: ["src/sample.ts", "beside.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [file, beside] = paths.value;
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const requested = { files: [file], bindings: [{ ...BINDING, edition: edition.value }] };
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
    const requested = { files: [file.value], bindings: [{ ...BINDING, edition: edition.value }] };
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
  const paths = everyOk({
    entries: ["src/sample.ts", "outside.ts"] as const,
    resolve: createRepoPath,
  });
  assert(paths.outcome === "ok");
  const [file, outside] = paths.value;
  const edition = createEdition("1");
  assert(edition.outcome === "ok");
  const requested = { files: [file], bindings: [{ ...BINDING, edition: edition.value }] };
  const report = {
    hits: [],
    nativeExceptions: [],
    measured: [],
    inapplicable: [{ check: BINDING.address, file: outside }],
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
