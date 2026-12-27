import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { OBSERVED_PAIRS } from "../../../domain/runner/check-observations.ts";
import type { RunnerOutputFault } from "../../../domain/runner/runner-output-fault.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { RUNNER_OUTPUT_FAULT_FIELDS } from "./runner-output-fault-fields.ts";

describe("RUNNER_OUTPUT_FAULT_FIELDS", () => {
  it.each<{ readonly fault: RunnerOutputFault; readonly carried: RegExp }>([
    {
      fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "ENOENT" },
      carried: /\/install\/runner\.ts\b.*\bENOENT$/u,
    },
    { fault: { kind: "call-threw", detail: "boom" }, carried: /\bboom$/u },
    {
      fault: {
        kind: "output-refused",
        fields: [{ kind: "field-refused", path: ["flaggedLines"], refusal: { kind: "missing" } }],
      },
      carried: /\bflaggedLines\b/u,
    },
    {
      fault: { kind: "case-without-one-verdict", check: "loops#counted", caseName: "while" },
      carried: /\bwhile\b.*\bloops#counted$/u,
    },
    {
      fault: { kind: "verdict-on-unknown-case", check: "loops#counted", caseName: "while" },
      carried: /\bwhile\b.*\bloops#counted$/u,
    },
    {
      fault: { kind: "exception-not-requested", check: "loops#counted" },
      carried: /\bloops#counted\b/u,
    },
    {
      fault: { kind: "options-off-not-requested", check: "loops#counted" },
      carried: /\bloops#counted\b/u,
    },
    {
      fault: {
        kind: "case-unlinted",
        caseName: "class",
        messages: [
          { kind: "parser-text", parser: "eslint", text: "'{' expected" },
          { kind: "parser-text", parser: "eslint", text: "')' expected" },
        ],
      },
      carried: /\bclass\b.*'\{' expected; '\)' expected$/u,
    },
  ])("gives $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapFailureToText({
      table: RUNNER_OUTPUT_FAULT_FIELDS,
      wording: { failure: fault },
    });

    expect(text).toMatch(carried);
  });

  it.each(OBSERVED_PAIRS)(
    "gives a pair of %s nobody requested with its check and file",
    (observed) => {
      const file = createRepoPath("src/a.ts");
      assert(file.outcome === "ok");

      const text = mapFailureToText({
        table: RUNNER_OUTPUT_FAULT_FIELDS,
        wording: {
          failure: {
            kind: "pair-not-requested",
            observed,
            check: "loops#counted",
            file: file.value,
          },
        },
      });

      expect(text).toMatch(/\bloops#counted\b.*\bsrc\/a\.ts\b/u);
    },
  );

  it("gives a refused file config with its file and each field refused", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");

    const text = mapFailureToText({
      table: RUNNER_OUTPUT_FAULT_FIELDS,
      wording: {
        failure: {
          kind: "file-config-refused",
          file: file.value,
          fields: [
            {
              kind: "field-refused",
              path: ["rules", "acme/no-any", 0],
              refusal: { kind: "missing" },
            },
          ],
        },
      },
    });

    expect(text).toMatch(/\bsrc\/a\.ts\b.*\bacme\/no-any\b/su);
  });
});
