import { describe, expect, it } from "vitest";

import { mapLayerFoldersToLayers } from "./layers-mapping.ts";

describe("mapLayerFoldersToLayers", () => {
  it("lists the three layers innermost first, each named by its role, with every folder kept", () => {
    const objectForm = {
      adapters: ["src/adapters", "web/adapters"],
      domain: ["src/domain"],
      application: ["src/application"],
    };

    const layers = mapLayerFoldersToLayers(objectForm);

    expect(layers).toEqual([
      { name: "domain", role: "domain", folders: ["src/domain"] },
      { name: "application", role: "application", folders: ["src/application"] },
      { name: "adapters", role: "adapters", folders: ["src/adapters", "web/adapters"] },
    ]);
  });

  it("leaves out a layer the object form did not declare", () => {
    const objectForm = { adapters: ["src/adapters"] };

    const layers = mapLayerFoldersToLayers(objectForm);

    expect(layers).toEqual([{ name: "adapters", role: "adapters", folders: ["src/adapters"] }]);
  });

  it("leaves out a layer the object form declared with no folders", () => {
    const objectForm = { domain: [], adapters: ["src/adapters"] };

    const layers = mapLayerFoldersToLayers(objectForm);

    expect(layers).toEqual([{ name: "adapters", role: "adapters", folders: ["src/adapters"] }]);
  });

  it("lists no layers for an empty object form", () => {
    const objectForm = {};

    const layers = mapLayerFoldersToLayers(objectForm);

    expect(layers).toEqual([]);
  });
});
