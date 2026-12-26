import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { Layer } from "../../domain/settings/conventions.ts";
import { layersWireSchema, mapLayersToWire } from "./layers.ts";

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
      name: "one folder in two layers",
      wire: [
        { name: "domain", role: "domain", folders: ["src/core"] },
        { name: "adapters", role: "adapters", folders: ["src/core"] },
      ],
      issue: {
        message: "src/core is listed more than once; a folder belongs to one layer, once",
        path: [],
      },
    },
    {
      name: "one folder listed twice within a layer",
      wire: [{ name: "domain", role: "domain", folders: ["src/domain", "src/domain"] }],
      issue: {
        message: "src/domain is listed more than once; a folder belongs to one layer, once",
        path: [],
      },
    },
    {
      name: "one folder listed three times within a layer",
      wire: [
        { name: "domain", role: "domain", folders: ["src/domain", "src/domain", "src/domain"] },
      ],
      issue: {
        message: "src/domain is listed more than once; a folder belongs to one layer, once",
        path: [],
      },
    },
    {
      name: "two layers of one name",
      wire: [
        { name: "core", role: "domain", folders: ["src/domain"] },
        { name: "core", role: "adapters", folders: ["src/adapters"] },
      ],
      issue: { message: "core names more than one layer; a layer name is used once", path: [] },
    },
    {
      name: "a layer reaching a later layer",
      wire: [
        { name: "domain", role: "domain", folders: ["src/domain"], reaches: ["adapters"] },
        { name: "adapters", role: "adapters", folders: ["src/adapters"] },
      ],
      issue: {
        message:
          "domain reaches adapters, which is not listed before it; a layer reaches only earlier layers",
        path: [],
      },
    },
    {
      name: "a layer reaching itself",
      wire: [{ name: "domain", role: "domain", folders: ["src/domain"], reaches: ["domain"] }],
      issue: {
        message:
          "domain reaches domain, which is not listed before it; a layer reaches only earlier layers",
        path: [],
      },
    },
    {
      name: "a layer reaching an unknown layer",
      wire: [
        { name: "domain", role: "domain", folders: ["src/domain"] },
        { name: "adapters", role: "adapters", folders: ["src/adapters"], reaches: ["core"] },
      ],
      issue: {
        message:
          "adapters reaches core, which is not listed before it; a layer reaches only earlier layers",
        path: [],
      },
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
      issue: { message: "adapters reaches domain more than once", path: [] },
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
      issue: { message: "adapters reaches domain more than once", path: [] },
    },
    {
      name: "no layers",
      wire: [],
      issue: { message: "layers lists at least one layer", path: [] },
    },
    {
      name: "a layer with no folders",
      wire: [{ name: "domain", role: "domain", folders: [] }],
      issue: { message: "Too small: expected array to have >=1 items", path: [0, "folders"] },
    },
    {
      name: "a role the model does not name",
      wire: [{ name: "infrastructure", role: "ports", folders: ["src/ports"] }],
      issue: {
        message: 'Invalid option: expected one of "domain"|"application"|"adapters"|"root"',
        path: [0, "role"],
      },
    },
    {
      name: "a layer name that is a path",
      wire: [{ name: "src/domain", role: "domain", folders: ["src/domain"] }],
      issue: { message: "a layer name is one name part, such as domain", path: [0, "name"] },
    },
    {
      name: "a layer folder that is a glob",
      wire: [{ name: "domain", role: "domain", folders: ["src/*/domain"] }],
      issue: { message: "a layer lists folders git tracks, not globs", path: [0, "folders", 0] },
    },
  ])("refuses $name", ({ wire, issue }) => {
    const parsed = layersWireSchema.safeParse(wire);

    assert(!parsed.success);
    const [refusal] = parsed.error.issues;
    assert.isDefined(refusal);

    expect(parsed.error.issues).toHaveLength(1);
    expect({ message: refusal.message, path: refusal.path }).toEqual(issue);
  });

  it("refuses repeated folders in the order each was first listed", () => {
    const wire = [
      { name: "domain", role: "domain", folders: ["src/a", "src/b", "src/b", "src/a"] },
    ];

    const parsed = layersWireSchema.safeParse(wire);

    assert(!parsed.success);
    const [first, second] = parsed.error.issues;
    assert.isDefined(first);
    assert.isDefined(second);

    expect(parsed.error.issues).toHaveLength(2);
    expect(first.path).toEqual([]);
    expect(first.message).toBe(
      "src/a is listed more than once; a folder belongs to one layer, once",
    );
    expect(second.path).toEqual([]);
    expect(second.message).toBe(
      "src/b is listed more than once; a folder belongs to one layer, once",
    );
  });
});

describe("mapLayersToWire", () => {
  it("writes reaches only where a layer leaves an earlier layer out", () => {
    const domain = createRepoPath("src/domain");
    assert(domain.outcome === "ok");
    const application = createRepoPath("src/application");
    assert(application.outcome === "ok");
    const adapters = createRepoPath("src/adapters");
    assert(adapters.outcome === "ok");
    const layers: readonly Layer[] = [
      { name: "domain", role: "domain", folders: [domain.value], reaches: [] },
      {
        name: "application",
        role: "application",
        folders: [application.value],
        reaches: ["domain"],
      },
      { name: "adapters", role: "adapters", folders: [adapters.value], reaches: ["domain"] },
    ];

    const wire = mapLayersToWire(layers);

    expect(wire).toEqual([
      { name: "domain", role: "domain", folders: ["src/domain"] },
      { name: "application", role: "application", folders: ["src/application"] },
      { name: "adapters", role: "adapters", folders: ["src/adapters"], reaches: ["domain"] },
    ]);
  });
});
