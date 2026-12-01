import { describe, expect, it } from "vitest";

import { runFailureOf } from "./run-failure.ts";

const ESLINT = "eslint" as const;

const ESLINT_ENGINE = { name: ESLINT };

describe("runFailureOf", () => {
  it("passes a not-ready-yet failure through", () => {
    expect(
      runFailureOf({
        source: {
          kind: "not-ready-yet",
          what: { thing: "command", command: "prune-debt" },
        },
      }),
    ).toEqual({
      kind: "not-ready-yet",
      what: { thing: "command", command: "prune-debt" },
    });
  });

  it("names the engine whose runner failed", () => {
    expect(
      runFailureOf({
        source: {
          kind: "runner-failed",
          mechanism: ESLINT,
          failure: { kind: "tool-failed", detail: "ESLint stopped" },
        },
      }),
    ).toEqual({
      kind: "engine-failed",
      engine: { named: "engine", engine: ESLINT_ENGINE },
      failure: { kind: "tool-failed", detail: "ESLint stopped" },
    });
  });

  it("names the engine whose runner is invalid", () => {
    expect(
      runFailureOf({
        source: { kind: "runner-invalid", mechanism: ESLINT, detail: "no run" },
      }),
    ).toEqual({
      kind: "engine-invalid",
      engine: { named: "engine", engine: ESLINT_ENGINE },
      detail: "no run",
    });
  });
});
