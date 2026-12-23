import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { BoundCatalogueOf } from "../application/ports/symptom-catalogue-repository.ts";
import type { SymptomCatalogue } from "../domain/language-layer/symptom-catalogue.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import type { BuildPlugin } from "./build-plugin.ts";
import { createEslintPlugin } from "./eslint-plugin-build.ts";

const createHostPorts = () => ({
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
  fileText: {
    read: vi.fn<FileTextPort["read"]>(),
    exists: vi.fn<FileTextPort["exists"]>(),
    write: vi.fn<FileTextPort["write"]>(),
  },
  modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
});

const createToolCatalogue = (request: {
  readonly symptoms: SymptomCatalogue["symptoms"];
}): SymptomCatalogue => ({
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: request.symptoms,
  reviewOnlyChecks: [],
  checks: [
    {
      name: "for-of",
      symptom: { ruleSet: "hone", name: "loop-keyword" },
      page: "loop-keyword/for-of.md",
      forms: [],
      findingSpecifics: [],
      engines: [{ name: "eslint" }],
    },
  ],
  namedBans: [],
});

const LOOP_KEYWORD: SymptomCatalogue["symptoms"][number] = {
  ruleSet: "hone",
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "a loop keyword",
  mayIndicate: [],
  breachUsuallySits: "in a loop",
  recipes: [],
  correctUses: [],
};

describe("createEslintPlugin", () => {
  it("gives the install root's load failure when the entry is not a file URL", async () => {
    const request = {
      ...createHostPorts(),
      moduleUrl: "https://example.com/hone/src/eslint-plugin.ts",
      boundCatalogueOf: vi.fn<BoundCatalogueOf>(),
      buildPlugin: vi.fn<BuildPlugin<string>>(),
    };

    const built = await createEslintPlugin(request);

    expect(request.buildPlugin).not.toHaveBeenCalled();
    expect(built).toEqual({
      outcome: "failed",
      error:
        "load failure: install-root-unresolvable https://example.com/hone/src/eslint-plugin.ts the text is not a file: URL\n",
    });
  });

  it("gives the run's load failure line when the install holds no tool catalogue", async () => {
    const request = {
      ...createHostPorts(),
      moduleUrl: "file:///install/src/eslint-plugin.ts",
      boundCatalogueOf: vi
        .fn<BoundCatalogueOf>()
        .mockReturnValue({ outcome: "ok", value: { held: "none" } }),
      buildPlugin: vi.fn<BuildPlugin<string>>(),
    };

    const built = await createEslintPlugin(request);

    expect(request.buildPlugin).not.toHaveBeenCalled();
    expect(built).toEqual({
      outcome: "failed",
      error:
        "load failure: catalogue-not-read /install/rules: the symptom catalogue is missing from this install; reinstall @hailstails/hone",
    });
  });

  it("gives the run's load failure line when a check names a symptom the catalogue lacks", async () => {
    const catalogue = createToolCatalogue({ symptoms: [] });
    const request = {
      ...createHostPorts(),
      moduleUrl: "file:///install/src/eslint-plugin.ts",
      boundCatalogueOf: vi
        .fn<BoundCatalogueOf>()
        .mockReturnValue({ outcome: "ok", value: { held: "catalogue", catalogue } }),
      buildPlugin: vi.fn<BuildPlugin<string>>(),
    };

    const built = await createEslintPlugin(request);

    expect(request.buildPlugin).not.toHaveBeenCalled();
    expect(built).toEqual({
      outcome: "failed",
      error:
        "load failure: symptom-unheld loop-keyword: the catalogue and the records disagree, since a check, sighting or record names this symptom and no catalogue holds it",
    });
  });

  it("builds the plugin from the tool catalogue's checks at the install root above its entry", async () => {
    const ports = createHostPorts();
    const catalogue = createToolCatalogue({ symptoms: [LOOP_KEYWORD] });
    const buildPlugin = vi
      .fn<BuildPlugin<string>>()
      .mockResolvedValue({ outcome: "ok", value: "plugin" });

    const built = await createEslintPlugin({
      ...ports,
      moduleUrl: "file:///install/src/eslint-plugin.ts",
      boundCatalogueOf: vi
        .fn<BoundCatalogueOf>()
        .mockReturnValue({ outcome: "ok", value: { held: "catalogue", catalogue } }),
      buildPlugin,
    });
    const buildCalls = buildPlugin.mock.calls;

    expect({ built, buildCalls }).toEqual({
      built: { outcome: "ok", value: "plugin" },
      buildCalls: [
        [
          {
            checks: [
              {
                name: "for-of",
                symptom: { ruleSet: "hone", name: "loop-keyword", title: "Loop keyword" },
                engines: [{ name: "eslint" }],
              },
            ],
            installRoot: "/install",
            ...ports,
          },
        ],
      ],
    });
  });

  it("words the plugin's build failure as the load failure line the run prints", async () => {
    const catalogue = createToolCatalogue({ symptoms: [LOOP_KEYWORD] });
    const request = {
      ...createHostPorts(),
      moduleUrl: "file:///install/src/eslint-plugin.ts",
      boundCatalogueOf: vi
        .fn<BoundCatalogueOf>()
        .mockReturnValue({ outcome: "ok", value: { held: "catalogue", catalogue } }),
      buildPlugin: vi.fn<BuildPlugin<string>>().mockResolvedValue({
        outcome: "failed",
        error: {
          kind: "runner-failed",
          mechanism: "eslint",
          failures: [
            {
              kind: "tool-failed",
              detail: { kind: "unconverted", text: "the core rules module is malformed" },
            },
          ],
        },
      }),
    };

    const built = await createEslintPlugin(request);

    expect(built).toEqual({
      outcome: "failed",
      error: "load failure: runner-failed eslint tool-failed the core rules module is malformed\n",
    });
  });
});
