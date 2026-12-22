import { assert, describe, expect, it, onTestFinished } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { absolutePathSchema } from "../../../content-files/absolute-path.ts";
import { createDefaultFileTextPort } from "../../../node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import { createChildEnginesStage, createDefaultMeasurementSessions } from "./child-measurement.ts";

describe("createDefaultMeasurementSessions", () => {
  it("runs the measurement entry in this Node, which answers each ask in one session with the absent repository's load failure", async () => {
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../../../../..`);
    const packageRoot = createRepoPath("packages/a");
    assert(packageRoot.outcome === "ok");
    const sessions = createDefaultMeasurementSessions();
    onTestFinished(() => {
      sessions.close();
    });
    const engines = createChildEnginesStage({
      sessions,
      fileText: createDefaultFileTextPort({}),
      path: createDefaultPathPort({}),
      installRoot,
      repoRoot: absolutePathSchema.parse("/absent-repository"),
      moduleExtension: ".ts",
    });

    const first = await engines({ tree: { tracked: [], unchecked: [], declaredConfigRoots: [] } });
    const second = await engines({
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [packageRoot.value] },
    });

    expect([first, second]).toEqual([
      {
        outcome: "failed",
        error: {
          context: "shared",
          failure: { kind: "config-absent", repo: "/absent-repository" },
        },
      },
      {
        outcome: "failed",
        error: {
          context: "shared",
          failure: { kind: "config-absent", repo: "/absent-repository" },
        },
      },
    ]);
  });
});
