import { describe, expect, it } from "vitest";

import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { versionOneEngineIdSchema, versionOneEngineNameOf } from "./version-one-engine-id.ts";

describe("versionOneEngineNameOf", () => {
  it.each<{ readonly engine: EngineId; readonly name: string }>([
    { engine: "walker", name: "audit" },
    { engine: "eslint", name: "eslint" },
    { engine: "oxlint", name: "oxlint" },
  ])("uses the v1 name for $engine", ({ engine, name }) => {
    const named = versionOneEngineNameOf(engine);

    expect(named).toBe(name);
  });
});

describe("versionOneEngineIdSchema", () => {
  it("refuses the version two Oxlint mechanism", () => {
    const parsed = versionOneEngineIdSchema.safeParse("oxlint");

    expect(parsed.success).toBe(false);
  });
});
