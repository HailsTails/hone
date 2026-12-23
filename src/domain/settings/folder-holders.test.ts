import { assert, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import type { Context, Layer } from "./conventions.ts";
import { mapFileToDeepestHolder, mapHoldersToReach } from "./folder-holders.ts";

it("names the layer of the folder a file sits in", () => {
  const domainFolder = createRepoPath("src/domain");
  assert(domainFolder.outcome === "ok");
  const applicationFolder = createRepoPath("src/application");
  assert(applicationFolder.outcome === "ok");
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
    folders: [applicationFolder.value],
    reaches: ["domain"],
  };

  const layer = mapFileToDeepestHolder({ holders: [domain, application], file: file.value });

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

  const layer = mapFileToDeepestHolder({ holders: [ports, application], file: file.value });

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

  const layer = mapFileToDeepestHolder({ holders: [domain], file: file.value });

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

  const reached = mapHoldersToReach({ importer, target: targetLayer });

  expect(reached).toBe(reach);
});

it("names the context of the deepest listed folder a file sits in", () => {
  const engines = createRepoPath("src/infrastructure/engines");
  assert(engines.outcome === "ok");
  const walker = createRepoPath("src/infrastructure/engines/walker");
  assert(walker.outcome === "ok");
  const file = createRepoPath("src/infrastructure/engines/walker/runner/runner.ts");
  assert(file.outcome === "ok");
  const enginesContext: Context = { name: "engines", folders: [engines.value], reaches: [] };
  const walkerContext: Context = { name: "walker", folders: [walker.value], reaches: [] };

  const context = mapFileToDeepestHolder({
    holders: [enginesContext, walkerContext],
    file: file.value,
  });

  expect(context).toBe(walkerContext);
});

it("names no context for a file outside every listed folder", () => {
  const engines = createRepoPath("src/infrastructure/engines");
  assert(engines.outcome === "ok");
  const file = createRepoPath("src/infrastructure/enginesque.ts");
  assert(file.outcome === "ok");

  const context = mapFileToDeepestHolder({
    holders: [{ name: "engines", folders: [engines.value], reaches: [] }],
    file: file.value,
  });

  expect(context).toBeUndefined();
});
