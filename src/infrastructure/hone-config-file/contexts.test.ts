import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { contextsWireSchema, mapContextsToFaults } from "./contexts.ts";

describe("contextsWireSchema", () => {
  it("reads a context's name, folders and reaches", () => {
    const wire = [{ name: "run-check", folders: ["src/domain/run"], reaches: [] }];

    const parsed = contextsWireSchema.safeParse(wire);

    expect(parsed).toEqual({ success: true, data: wire });
  });

  it.each([
    { name: "an empty list", wire: [] },
    {
      name: "a name holding a space",
      wire: [{ name: "run check", folders: ["src/domain/run"], reaches: [] }],
    },
    { name: "a context with no folders", wire: [{ name: "run", folders: [], reaches: [] }] },
    { name: "a context with no reaches", wire: [{ name: "run", folders: ["src/domain/run"] }] },
    {
      name: "a folder written as a glob",
      wire: [{ name: "run", folders: ["src/domain/*"], reaches: [] }],
    },
    {
      name: "a key no context holds",
      wire: [{ name: "run", folders: ["src/domain/run"], reaches: [], role: "domain" }],
    },
  ])("refuses $name", ({ wire }) => {
    const parsed = contextsWireSchema.safeParse(wire);

    expect(parsed.success).toBe(false);
  });
});

describe("mapContextsToFaults", () => {
  it("names each context and folder a broken list's faults are about", () => {
    const folder = createRepoPath("src/domain/kernel");
    assert(folder.outcome === "ok");

    const faults = mapContextsToFaults([
      { name: "kernel", folders: [folder.value], reaches: ["run", "run"] },
      { name: "kernel", folders: [folder.value], reaches: [] },
    ]);

    expect(faults).toEqual([
      { kind: "context-named-twice", context: "kernel" },
      { kind: "context-folder-listed-twice", folder: "src/domain/kernel" },
      { kind: "later-context-reached", context: "kernel", reached: "run" },
      { kind: "later-context-reached", context: "kernel", reached: "run" },
      { kind: "context-reached-twice", context: "kernel", reached: "run" },
    ]);
  });
});
