import { assert, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import type { Context, Layer } from "./conventions.ts";
import { mapFileToContext, mapFileToLayer } from "./layers.ts";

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

it("names the context of the deepest listed folder a file sits in", () => {
  const engines = createRepoPath("src/infrastructure/engines");
  assert(engines.outcome === "ok");
  const walker = createRepoPath("src/infrastructure/engines/walker");
  assert(walker.outcome === "ok");
  const file = createRepoPath("src/infrastructure/engines/walker/runner/runner.ts");
  assert(file.outcome === "ok");
  const enginesContext: Context = { name: "engines", folders: [engines.value], reaches: [] };
  const walkerContext: Context = { name: "walker", folders: [walker.value], reaches: [] };

  const context = mapFileToContext({ contexts: [enginesContext, walkerContext], file: file.value });

  expect(context).toBe(walkerContext);
});

it("names no context for a file outside every listed folder", () => {
  const engines = createRepoPath("src/infrastructure/engines");
  assert(engines.outcome === "ok");
  const file = createRepoPath("src/infrastructure/enginesque.ts");
  assert(file.outcome === "ok");

  const context = mapFileToContext({
    contexts: [{ name: "engines", folders: [engines.value], reaches: [] }],
    file: file.value,
  });

  expect(context).toBeUndefined();
});
