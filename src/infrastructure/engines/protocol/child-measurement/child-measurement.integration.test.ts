import { describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../../content-files/absolute-path.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import {
  createChildEnginesStage,
  createDefaultMeasurementExecutionPort,
} from "./child-measurement.ts";

describe("createDefaultMeasurementExecutionPort", () => {
  it("runs the measurement entry in this Node, which reports the absent repository's load failure", async () => {
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../../../../..`);
    const engines = createChildEnginesStage({
      execution: createDefaultMeasurementExecutionPort(),
      path: createDefaultPathPort({}),
      installRoot,
      repoRoot: absolutePathSchema.parse("/absent-repository"),
      moduleExtension: ".ts",
    });

    const runs = await engines({ tree: { tracked: [], unchecked: [], declaredConfigRoots: [] } });

    expect(runs).toEqual({
      outcome: "failed",
      error: {
        context: "settings",
        failure: { kind: "config-absent", repo: "/absent-repository" },
      },
    });
  });
});
