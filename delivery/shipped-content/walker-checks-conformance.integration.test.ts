import { assert, describe, expect, it, vi } from "vitest";

import { runCheckConformance } from "../../src/application/conformance/check-conformance.ts";
import type { NamedConformancePort } from "../../src/application/ports/engine/engine-port.ts";
import { TOOL_RULE_SET } from "../../src/domain/rule-set/rule-set-facts.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createNamedCheckExamplesRepository } from "../../src/infrastructure/content-files/rule-sets/named-check-examples.ts";
import { readBoundCatalogue } from "../../src/infrastructure/content-files/symptom-catalogues/bound-catalogue.ts";
import { namedChecksRunnerModuleSchema } from "../../src/infrastructure/engines/protocol/checks/checks-runner-module-schema.ts";
import { runBindingConformance } from "../../src/infrastructure/engines/protocol/conformance.ts";
import { toolchainBoundNamedChecksRunner } from "../../src/infrastructure/engines/protocol/toolchain/toolchain-bound-runner.ts";
import { createWalkerRunner } from "../../src/infrastructure/engines/walker/runner/create-walker-runner.ts";
import { namedChecksRunner } from "../../src/infrastructure/engines/walker/runner/runner.ts";
import {
  loadParsePort,
  typeScriptPeersNamed,
} from "../../src/infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import {
  createDefaultDirectoryPort,
  createDefaultEntryKindPort,
} from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../../src/infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { readVersionOneAdditions } from "../../src/infrastructure/upgrade/version-one-clauses/version-one-additions.ts";
import { runEngineChecksConformance } from "./engine-checks-conformance.ts";

const INSTALL_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../..`);

const FLOOR_PEERS = typeScriptPeersNamed({
  installRoot: INSTALL_ROOT,
  installForm: "source",
  packageName: "typescript-floor",
});

const CATALOGUE = readBoundCatalogue({
  readAdditions: readVersionOneAdditions,
  ruleSet: "hone",
  inheritedRecordKinds: [],
  installRoot: INSTALL_ROOT,
  ruleSetRoot: INSTALL_ROOT,
  fileText: createDefaultFileTextPort({}),
  path: createDefaultPathPort({}),
  directory: createDefaultDirectoryPort({}),
});

describe("the typescript-floor line", () => {
  it("loads TypeScript 4.8.4 from the development install", async () => {
    const loaded = await loadParsePort({ peers: FLOOR_PEERS });

    assert(loaded.outcome === "ok");
    expect(loaded.value.syntaxApi.version).toBe("4.8.4");
  });
});

describe("the shipped walker runner", () => {
  it("answers every walker check's flag and allow examples as they say", async () => {
    const path = createDefaultPathPort({});
    const examples = createNamedCheckExamplesRepository({
      fileText: createDefaultFileTextPort({}),
      path,
    });
    const runner = namedChecksRunnerModuleSchema.parse(namedChecksRunner);

    const conformance = await runEngineChecksConformance({
      engine: "walker",
      catalogue: CATALOGUE,
      runCheck: (check) =>
        runCheckConformance({
          ruleSet: TOOL_RULE_SET,
          check,
          engine: "walker",
          installRoot: INSTALL_ROOT,
          moduleExtension: ".ts",
          path,
          modules: createDefaultModuleLoaderPort({}),
          examples,
          enginePort: {
            load: vi
              .fn<NamedConformancePort["load"]>()
              .mockResolvedValue({ outcome: "ok", value: runner }),
            conform: runBindingConformance,
          },
        }),
    });

    expect(conformance).toEqual({ outcome: "ok", value: [] });
  });

  it("answers them the same on TypeScript 4.8.4", async () => {
    const path = createDefaultPathPort({});
    const examples = createNamedCheckExamplesRepository({
      fileText: createDefaultFileTextPort({}),
      path,
    });
    const runner = namedChecksRunnerModuleSchema.parse(
      toolchainBoundNamedChecksRunner({
        fileScope: "tracked",
        projectedKinds: [],
        toolchain: loadParsePort({ peers: FLOOR_PEERS }),
        runnerOf: (parse) =>
          createWalkerRunner({
            fileText: createDefaultFileTextPort({}),
            modules: createDefaultModuleLoaderPort({}),
            path,
            parse,
            entryKind: createDefaultEntryKindPort({}),
          }),
      }),
    );

    const conformance = await runEngineChecksConformance({
      engine: "walker",
      catalogue: CATALOGUE,
      runCheck: (check) =>
        runCheckConformance({
          ruleSet: TOOL_RULE_SET,
          check,
          engine: "walker",
          installRoot: INSTALL_ROOT,
          moduleExtension: ".ts",
          path,
          modules: createDefaultModuleLoaderPort({}),
          examples,
          enginePort: {
            load: vi
              .fn<NamedConformancePort["load"]>()
              .mockResolvedValue({ outcome: "ok", value: runner }),
            conform: runBindingConformance,
          },
        }),
    });

    expect(conformance).toEqual({ outcome: "ok", value: [] });
  });
});
