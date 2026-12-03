import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import type { Layer } from "../../domain/settings/conventions.ts";
import { layersWireSchema, mapLayersToWire, objectFormLayersSchema } from "./layers.ts";

describe("layersWireSchema", () => {
  it("gives a layer with no reaches every earlier layer, and keeps a declared reaches as written", () => {
    const wire = [
      { name: "domain", role: "domain", folders: ["src/domain"] },
      { name: "ports", role: "application", folders: ["src/ports"] },
      { name: "adapters", role: "adapters", folders: ["src/adapters"], reaches: ["domain"] },
      { name: "entry", role: "root", folders: ["src"] },
    ];

    const layers = layersWireSchema.parse(wire);

    expect(layers).toEqual([
      { name: "domain", role: "domain", folders: ["src/domain"], reaches: [] },
      { name: "ports", role: "application", folders: ["src/ports"], reaches: ["domain"] },
      { name: "adapters", role: "adapters", folders: ["src/adapters"], reaches: ["domain"] },
      {
        name: "entry",
        role: "root",
        folders: ["src"],
        reaches: ["domain", "ports", "adapters"],
      },
    ]);
  });
});

describe("objectFormLayersSchema", () => {
  it.each([
    { name: "the earlier object form", layers: { domain: ["src/domain"] }, objectForm: true },
    { name: "an empty object", layers: {}, objectForm: true },
    { name: "the ordered list", layers: [], objectForm: false },
  ])("reads $name as object form: $objectForm", ({ layers, objectForm }) => {
    const parsed = objectFormLayersSchema.safeParse(layers);

    expect(parsed.success).toBe(objectForm);
  });
});

describe("mapLayersToWire", () => {
  it("writes reaches only where a layer leaves an earlier layer out", () => {
    const layers: readonly Layer[] = [
      { name: "domain", role: "domain", folders: [repoPathOf("src/domain")], reaches: [] },
      {
        name: "application",
        role: "application",
        folders: [repoPathOf("src/application")],
        reaches: ["domain"],
      },
      {
        name: "adapters",
        role: "adapters",
        folders: [repoPathOf("src/adapters")],
        reaches: ["domain"],
      },
    ];

    const wire = mapLayersToWire(layers);

    expect(wire).toEqual([
      { name: "domain", role: "domain", folders: ["src/domain"] },
      { name: "application", role: "application", folders: ["src/application"] },
      { name: "adapters", role: "adapters", folders: ["src/adapters"], reaches: ["domain"] },
    ]);
  });
});
