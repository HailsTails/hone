import { describe, expect, it } from "vitest";

import { createRunFailure, type RunFailureSource } from "./run-failure.ts";

describe("createRunFailure", () => {
  it("tags a not-ready-yet failure as the command line's", () => {
    const source: RunFailureSource = {
      kind: "not-ready-yet",
      what: { thing: "command", command: "prune-debt" },
    };

    const failure = createRunFailure({ source });

    expect(failure).toEqual({
      context: "command-line",
      failure: { kind: "not-ready-yet", what: { thing: "command", command: "prune-debt" } },
    });
  });

  it("tags an engine whose runner is invalid as the engines'", () => {
    const source: RunFailureSource = {
      kind: "runner-invalid",
      mechanism: "eslint",
      fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "no run" },
    };

    const failure = createRunFailure({ source });

    expect(failure).toEqual({
      context: "engines",
      failure: {
        kind: "engine-invalid",
        engine: "eslint",
        fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "no run" },
      },
    });
  });
});
