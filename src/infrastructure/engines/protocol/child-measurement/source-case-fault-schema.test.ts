import { describe, expect, it } from "vitest";

import { sourceCaseFaultSchema } from "./source-case-fault-schema.ts";

describe("sourceCaseFaultSchema", () => {
  it("reads a case's refused field back whole", () => {
    const fault = { kind: "field-refused", path: ["flag", 3], refusal: { kind: "missing" } };

    const parsed = sourceCaseFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it.each([
    { kind: "layer-named-twice", layer: "core" },
    { kind: "layer-folder-listed-twice", folder: "src/core" },
    { kind: "later-layer-reached", layer: "core", reached: "app" },
    { kind: "layer-reached-twice", layer: "app", reached: "core" },
  ])("reads a case whose layers are refused as $kind back whole", (layersFault) => {
    const fault = { kind: "case-layers-refused", sourceCase: "two-cores", fault: layersFault };

    const parsed = sourceCaseFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });
});
