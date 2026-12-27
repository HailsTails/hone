import { describe, expect, it } from "vitest";

import type { VersionOneSelectionFailure } from "../../../domain/report/version-one-load-failure.ts";
import { mapVersionOneSelectionFailureToFields } from "./version-one-selection-fields.ts";

describe("mapVersionOneSelectionFailureToFields, failures worded under another kind", () => {
  it.each<{
    readonly name: string;
    readonly failure: VersionOneSelectionFailure;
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
  ])("words $name", ({ failure, fields }) => {
    const worded = mapVersionOneSelectionFailureToFields({ failure });

    expect(worded).toEqual(fields);
  });
});
