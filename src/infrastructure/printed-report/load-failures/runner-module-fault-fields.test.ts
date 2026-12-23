import { describe, expect, it } from "vitest";

import type { RunnerModuleFault } from "../../../domain/runner/runner-module-fault.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { RUNNER_MODULE_FAULT_FIELDS } from "./runner-module-fault-fields.ts";

describe("RUNNER_MODULE_FAULT_FIELDS", () => {
  it.each<{ readonly fault: RunnerModuleFault; readonly carried: RegExp }>([
    {
      fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "ENOENT" },
      carried: /\/install\/runner\.ts\b.*\bENOENT$/u,
    },
    {
      fault: {
        kind: "module-refused",
        fields: [{ kind: "field-refused", path: ["conform"], refusal: { kind: "missing" } }],
      },
      carried: /\bconform\b/u,
    },
  ])("gives $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapFailureToText({
      table: RUNNER_MODULE_FAULT_FIELDS,
      wording: { failure: fault },
    });

    expect(text).toMatch(carried);
  });
});
