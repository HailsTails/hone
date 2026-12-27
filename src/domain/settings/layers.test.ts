import { assert, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import type { Layer } from "./conventions.ts";
import { mapFileToLayer, mapLayersToReach } from "./layers.ts";

it("names the layer of the folder a file sits in, wherever that layer lists it", () => {
  const domainFolder = createRepoPath("src/domain");
  assert(domainFolder.outcome === "ok");
  const applicationFolder = createRepoPath("src/application");
  assert(applicationFolder.outcome === "ok");
  const operationsFolder = createRepoPath("src/operations");
  assert(operationsFolder.outcome === "ok");
  const file = createRepoPath("src/application/run/run.ts");
  assert(file.outcome === "ok");
  const domain: Layer = {
    name: "domain",
    role: "domain",
    folders: [domainFolder.value],
    reaches: [],
  };
  const application: Layer = {
    name: "application",
    role: "application",
    folders: [operationsFolder.value, applicationFolder.value],
    reaches: ["domain"],
  };

  const layer = mapFileToLayer({ layers: [domain, application], file: file.value });

  expect(layer).toBe(application);
});

it("names the layer of the deepest listed folder when one layer's folder sits inside another's", () => {
  const applicationFolder = createRepoPath("src/application");
  assert(applicationFolder.outcome === "ok");
  const portsFolder = createRepoPath("src/application/ports");
  assert(portsFolder.outcome === "ok");
  const file = createRepoPath("src/application/ports/engine/engine-port.ts");
  assert(file.outcome === "ok");
  const ports: Layer = { name: "ports", role: "domain", folders: [portsFolder.value], reaches: [] };
  const application: Layer = {
    name: "application",
    role: "application",
    folders: [applicationFolder.value],
    reaches: ["ports"],
  };

  const layer = mapFileToLayer({ layers: [ports, application], file: file.value });

  expect(layer).toBe(ports);
});

it("names no layer for a file outside every listed folder", () => {
  const domainFolder = createRepoPath("src/domain");
  assert(domainFolder.outcome === "ok");
  const file = createRepoPath("src/domainish/value.ts");
  assert(file.outcome === "ok");
  const domain: Layer = {
    name: "domain",
    role: "domain",
    folders: [domainFolder.value],
    reaches: [],
  };

  const layer = mapFileToLayer({ layers: [domain], file: file.value });

  expect(layer).toBeUndefined();
});

it.each([
  { name: "itself", target: "application", reach: "reached" },
  { name: "a layer it lists in its reaches", target: "domain", reach: "reached" },
  { name: "a layer it does not list", target: "infrastructure", reach: "unreached" },
] as const)("reads a layer reaching $name as $reach", ({ target, reach }) => {
  const folder = createRepoPath("src/application");
  assert(folder.outcome === "ok");
  const importer: Layer = {
    name: "application",
    role: "application",
    folders: [folder.value],
    reaches: ["domain"],
  };
  const targetLayer: Layer = { name: target, role: "domain", folders: [], reaches: [] };

  const reached = mapLayersToReach({ importer, target: targetLayer });

  expect(reached).toBe(reach);
});
