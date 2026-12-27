import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import type { Layer } from "../../domain/settings/conventions.ts";
import { readDocumentFields } from "../content-files/document-fields.ts";
import { layersWireSchema, mapLayersToFaults, mapLayersToWire } from "./layers.ts";

describe("layersWireSchema", () => {
  it("refuses an explicitly undefined reach list", () => {
    const wire = [{ name: "domain", role: "domain", folders: ["src/domain"], reaches: undefined }];

    const parsed = layersWireSchema.safeParse(wire);

    expect(parsed.success).toBe(false);
  });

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

describe("layersWireSchema refusals", () => {
  it.each([
    {
      name: "no layers",
      wire: [],
      path: [],
      refusal: { kind: "list-too-short", minimum: 1 },
    },
    {
      name: "a layer with no folders",
      wire: [{ name: "domain", role: "domain", folders: [] }],
      path: [0, "folders"],
      refusal: { kind: "list-too-short", minimum: 1 },
    },
    {
      name: "a role the model does not name",
      wire: [{ name: "infrastructure", role: "ports", folders: ["src/ports"] }],
      path: [0, "role"],
      refusal: {
        kind: "value-not-allowed",
        allowed: ["domain", "application", "adapters", "root"],
      },
    },
    {
      name: "a layer name that is a path",
      wire: [{ name: "src/domain", role: "domain", folders: ["src/domain"] }],
      path: [0, "name"],
      refusal: { kind: "text-misformed", form: "layer-name" },
    },
    {
      name: "a layer folder that is a glob",
      wire: [{ name: "domain", role: "domain", folders: ["src/*/domain"] }],
      path: [0, "folders", 0],
      refusal: { kind: "text-misformed", form: "repo-path-without-wildcards" },
    },
  ])("refuses $name", ({ wire, path, refusal }) => {
    const read = readDocumentFields({ schema: layersWireSchema, document: wire });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path, refusal }],
    });
  });
});

describe("mapLayersToFaults", () => {
  it("finds none in layers that each reach only earlier ones", () => {
    const layers = layersWireSchema.parse([
      { name: "domain", role: "domain", folders: ["src/domain"] },
      { name: "adapters", role: "adapters", folders: ["src/adapters"], reaches: ["domain"] },
    ]);

    const faults = mapLayersToFaults(layers);

    expect(faults).toEqual([]);
  });

  it.each([
    {
      name: "one folder in two layers",
      wire: [
        { name: "domain", role: "domain", folders: ["src/core"] },
        { name: "adapters", role: "adapters", folders: ["src/core"] },
      ],
      faults: [{ kind: "layer-folder-listed-twice", folder: "src/core" }],
    },
    {
      name: "one folder listed twice within a layer",
      wire: [{ name: "domain", role: "domain", folders: ["src/domain", "src/domain"] }],
      faults: [{ kind: "layer-folder-listed-twice", folder: "src/domain" }],
    },
    {
      name: "one folder listed three times within a layer",
      wire: [
        { name: "domain", role: "domain", folders: ["src/domain", "src/domain", "src/domain"] },
      ],
      faults: [{ kind: "layer-folder-listed-twice", folder: "src/domain" }],
    },
    {
      name: "two layers of one name",
      wire: [
        { name: "core", role: "domain", folders: ["src/domain"] },
        { name: "core", role: "adapters", folders: ["src/adapters"] },
      ],
      faults: [{ kind: "layer-named-twice", layer: "core" }],
    },
    {
      name: "a layer reaching a later layer",
      wire: [
        { name: "domain", role: "domain", folders: ["src/domain"], reaches: ["adapters"] },
        { name: "adapters", role: "adapters", folders: ["src/adapters"] },
      ],
      faults: [{ kind: "later-layer-reached", layer: "domain", reached: "adapters" }],
    },
    {
      name: "a layer reaching itself",
      wire: [{ name: "domain", role: "domain", folders: ["src/domain"], reaches: ["domain"] }],
      faults: [{ kind: "later-layer-reached", layer: "domain", reached: "domain" }],
    },
    {
      name: "a layer reaching an unknown layer",
      wire: [
        { name: "domain", role: "domain", folders: ["src/domain"] },
        { name: "adapters", role: "adapters", folders: ["src/adapters"], reaches: ["core"] },
      ],
      faults: [{ kind: "later-layer-reached", layer: "adapters", reached: "core" }],
    },
    {
      name: "a layer reaching one layer twice",
      wire: [
        { name: "domain", role: "domain", folders: ["src/domain"] },
        {
          name: "adapters",
          role: "adapters",
          folders: ["src/adapters"],
          reaches: ["domain", "domain"],
        },
      ],
      faults: [{ kind: "layer-reached-twice", layer: "adapters", reached: "domain" }],
    },
    {
      name: "a layer reaching one layer three times",
      wire: [
        { name: "domain", role: "domain", folders: ["src/domain"] },
        {
          name: "adapters",
          role: "adapters",
          folders: ["src/adapters"],
          reaches: ["domain", "domain", "domain"],
        },
      ],
      faults: [{ kind: "layer-reached-twice", layer: "adapters", reached: "domain" }],
    },
  ])("finds $name", ({ wire, faults }) => {
    const layers = layersWireSchema.parse(wire);

    const found = mapLayersToFaults(layers);

    expect(found).toEqual(faults);
  });

  it("gives repeated folders in the order each was first listed", () => {
    const layers = layersWireSchema.parse([
      { name: "domain", role: "domain", folders: ["src/a", "src/b", "src/b", "src/a"] },
    ]);

    const faults = mapLayersToFaults(layers);

    expect(faults).toEqual([
      { kind: "layer-folder-listed-twice", folder: "src/a" },
      { kind: "layer-folder-listed-twice", folder: "src/b" },
    ]);
  });
});

describe("mapLayersToWire", () => {
  it("writes reaches only where a layer leaves an earlier layer out", () => {
    const folders = {
      domain: "src/domain",
      application: "src/application",
      adapters: "src/adapters",
    };
    assert(areRepoPaths(folders));
    const { domain, application, adapters } = folders;
    const layers: readonly Layer[] = [
      { name: "domain", role: "domain", folders: [domain], reaches: [] },
      { name: "application", role: "application", folders: [application], reaches: ["domain"] },
      { name: "adapters", role: "adapters", folders: [adapters], reaches: ["domain"] },
    ];

    const wire = mapLayersToWire(layers);

    expect(wire).toEqual([
      { name: "domain", role: "domain", folders: ["src/domain"] },
      { name: "application", role: "application", folders: ["src/application"] },
      { name: "adapters", role: "adapters", folders: ["src/adapters"], reaches: ["domain"] },
    ]);
  });
});
