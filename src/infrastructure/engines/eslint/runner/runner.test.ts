import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import { namedChecksRunnerModuleSchema } from "../../protocol/checks/checks-runner-module-schema.ts";
import * as runnerModule from "./runner.ts";

const { namedChecksRunner } = runnerModule;

describe("runner", () => {
  it("exposes the named runner, the named configuration run, the projection steps and the landing directive reader", () => {
    expect({ ...runnerModule }).toEqual({
      namedChecksRunner: expect.any(Object),
      mapLandingToEslintDirectives: expect.any(Function),
      namedConfigurationRun: expect.any(Function),
      projectionSteps: expect.any(Function),
    });
  });

  it("exports a checks runner module core accepts, projecting config overrides and inline disables", () => {
    const parsed = namedChecksRunnerModuleSchema.safeParse(namedChecksRunner);

    expect(parsed).toEqual({
      success: true,
      data: {
        fileScope: "typescript",
        projectedKinds: ["config-override", "inline-disable"],
        run: expect.any(Function),
        conform: expect.any(Function),
        project: expect.any(Function),
      },
    });
  });

  it("refuses a check whose settings name a plugin module outside the piece folder before loading anything", async () => {
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const conformed = await namedChecksRunner.conform({
      bindings: [
        {
          address: "first-symptom#first-check",
          ruleSet: "hone",
          engine: "eslint",
          checkOptions: { kind: "piece" },
          anchor: { kind: "file" },
          pieceRoot: "/install/checks/eslint/first-symptom/first-check",
          settingValues: {},
          edition: firstEdition.value,
          settings: { pluginNamespace: "xx", pluginModule: "../x.ts", rule: "first-check" },
        },
      ],
      cases: [
        {
          name: "one line",
          fileName: srcA.value,
          source: "const a = 1;\n",
          expectedLines: [],
        },
      ],
    });

    expect(conformed).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: "/install/checks/eslint/first-symptom/first-check",
          detail: {
            kind: "settings-refused",
            fields: [
              {
                kind: "field-refused",
                path: ["pluginModule"],
                refusal: { kind: "text-misformed", form: "piece-module" },
              },
            ],
          },
        },
      ],
    });
  });
});
