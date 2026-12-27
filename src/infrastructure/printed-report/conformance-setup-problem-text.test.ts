import { describe, expect, it } from "vitest";

import type { ConformanceSetupProblem } from "../../domain/runner/conformance-setup-problem-types.ts";
import {
  mapConformanceSetupProblemToFailure,
  mapSetupResultToPublished,
} from "./conformance-setup-problem-text.ts";

describe("mapConformanceSetupProblemToFailure", () => {
  it.each<{ readonly problem: ConformanceSetupProblem; readonly carried: RegExp }>([
    {
      problem: { kind: "address-invalid", check: "../example#sample" },
      carried: /^\.\.\/example#sample$/u,
    },
    { problem: { kind: "file-invalid", file: "/abs/a.ts" }, carried: /^\/abs\/a\.ts$/u },
    {
      problem: { kind: "rule-set-invalid", fault: { kind: "name-refused", name: "Acme" } },
      carried: /\bAcme\b.*\bhone\b/u,
    },
    {
      problem: {
        kind: "check-missing",
        failure: { kind: "piece-missing", address: "example#absent", mechanism: "walker" },
      },
      carried: /\bexample#absent\b.*\bwalker\b/u,
    },
    {
      problem: {
        kind: "rule-set-unloadable",
        failure: { kind: "piece-missing", address: "example#gone", mechanism: "eslint" },
      },
      carried: /\bexample#gone\b.*\beslint\b/u,
    },
    {
      problem: {
        kind: "runner-unloadable",
        failure: { kind: "piece-missing", address: "example#lost", mechanism: "oxlint" },
      },
      carried: /\bexample#lost\b.*\boxlint\b/u,
    },
    {
      problem: {
        kind: "runner-refused",
        engine: "walker",
        failures: [{ kind: "pieces-on-old-entry", pieceRoots: ["/install/piece"] }],
      },
      carried: /\bwalker\b.*\/install\/piece\b/u,
    },
  ])("gives $problem.kind the text of the data it carries", ({ problem, carried }) => {
    const failure = mapConformanceSetupProblemToFailure({ problem });

    expect(failure).toEqual({ kind: problem.kind, detail: expect.stringMatching(carried) });
  });
});

describe("mapSetupResultToPublished", () => {
  it("keeps a value as it is", () => {
    const published = mapSetupResultToPublished({ result: { outcome: "ok", value: "src/a.ts" } });

    expect(published).toEqual({ outcome: "ok", value: "src/a.ts" });
  });

  it("words a problem as the published failure", () => {
    const published = mapSetupResultToPublished({
      result: { outcome: "failed", error: { kind: "file-invalid", file: "/abs/a.ts" } },
    });

    expect(published).toEqual({
      outcome: "failed",
      error: { kind: "file-invalid", detail: "/abs/a.ts" },
    });
  });
});
