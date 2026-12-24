import { describe, expect, it } from "vitest";

import type { SharedLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { mapSharedLoadFailureToFields } from "./shared-load-failure-fields.ts";

describe("mapSharedLoadFailureToFields, failures worded under another kind", () => {
  it.each<{
    readonly name: string;
    readonly failure: SharedLoadFailure;
    readonly fields: readonly string[];
  }>([
    {
      name: "an engine the rule set does not run the check on",
      failure: {
        kind: "mechanism-not-allowed",
        address: "loop-keyword#loops",
        mechanism: "walker",
      },
      fields: ["engine-not-allowed", "loop-keyword#loops", "walker:", expect.any(String)],
    },
    {
      name: "a check the engine does not hold",
      failure: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
      fields: ["check-missing", "loop-keyword#loops", "walker"],
    },
    {
      name: "a measurement child that did not finish",
      failure: {
        kind: "measurement-unfinished",
        failure: {
          kind: "policy-invalid",
          parserText: { kind: "parser-text", parser: "node", text: "bad executable" },
        },
      },
      fields: ["unexpected-error", expect.any(String), "bad executable"],
    },
  ])("words $name", ({ failure, fields }) => {
    const worded = mapSharedLoadFailureToFields({ failure });

    expect(worded).toEqual(fields);
  });
});
