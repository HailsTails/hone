import { assert, describe, expect, it } from "vitest";
import { z } from "zod";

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

describe("layersWireSchema refusals", () => {
  it.each([
    {
      name: "one folder in two layers",
      wire: [
        { name: "domain", role: "domain", folders: ["src/core"] },
        { name: "adapters", role: "adapters", folders: ["src/core"] },
      ],
      refusal: "✖ src/core is listed more than once; a folder belongs to one layer, once",
    },
    {
      name: "two layers of one name",
      wire: [
        { name: "core", role: "domain", folders: ["src/domain"] },
        { name: "core", role: "adapters", folders: ["src/adapters"] },
      ],
      refusal: "✖ core names more than one layer; a layer name is used once",
    },
    {
      name: "a layer reaching a later layer",
      wire: [
        { name: "domain", role: "domain", folders: ["src/domain"], reaches: ["adapters"] },
        { name: "adapters", role: "adapters", folders: ["src/adapters"] },
      ],
      refusal:
        "✖ domain reaches adapters, which is not listed before it; a layer reaches only earlier layers",
    },
    {
      name: "a layer reaching itself",
      wire: [{ name: "domain", role: "domain", folders: ["src/domain"], reaches: ["domain"] }],
      refusal:
        "✖ domain reaches domain, which is not listed before it; a layer reaches only earlier layers",
    },
    {
      name: "a layer reaching an unknown layer",
      wire: [
        { name: "domain", role: "domain", folders: ["src/domain"] },
        { name: "adapters", role: "adapters", folders: ["src/adapters"], reaches: ["core"] },
      ],
      refusal:
        "✖ adapters reaches core, which is not listed before it; a layer reaches only earlier layers",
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
      refusal: "✖ adapters reaches domain more than once",
    },
    { name: "no layers", wire: [], refusal: "✖ layers lists at least one layer" },
    {
      name: "a layer with no folders",
      wire: [{ name: "domain", role: "domain", folders: [] }],
      refusal: "✖ Too small: expected array to have >=1 items\n  → at [0].folders",
    },
    {
      name: "a role the model does not name",
      wire: [{ name: "infrastructure", role: "ports", folders: ["src/ports"] }],
      refusal:
        '✖ Invalid option: expected one of "domain"|"application"|"adapters"|"root"\n  → at [0].role',
    },
    {
      name: "a layer name that is a path",
      wire: [{ name: "src/domain", role: "domain", folders: ["src/domain"] }],
      refusal: "✖ a layer name is one name part, such as domain\n  → at [0].name",
    },
    {
      name: "a layer folder that is a glob",
      wire: [{ name: "domain", role: "domain", folders: ["src/*/domain"] }],
      refusal: "✖ a layer lists folders git tracks, not globs\n  → at [0].folders[0]",
    },
  ])("refuses $name", ({ wire, refusal }) => {
    const parsed = layersWireSchema.safeParse(wire);

    assert(!parsed.success);
    expect(z.prettifyError(parsed.error)).toBe(refusal);
  });
});

describe("objectFormLayersSchema", () => {
  it.each([
    { name: "the earlier object form", layers: { domain: ["src/domain"] }, objectForm: true },
    { name: "an empty object", layers: {}, objectForm: true },
    { name: "the ordered list", layers: [], objectForm: false },
    { name: "an object naming another layer", layers: { domian: ["src"] }, objectForm: false },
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
