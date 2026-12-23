import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { RunnerOutputFault } from "../../../domain/runner/runner-output-fault.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { RUNNER_OUTPUT_FAULT_FIELDS } from "./runner-output-fault-fields.ts";

describe("RUNNER_OUTPUT_FAULT_FIELDS", () => {
  it.each<{ readonly fault: RunnerOutputFault; readonly carried: RegExp }>([
    {
      fault: { kind: "unconverted", text: "rules: expected array" },
      carried: /^rules: expected array$/u,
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
