import { describe, expect, it } from "vitest";

import type { RunLoadFailure } from "./run-load-failure.ts";
import {
  mapVersionOneSourceToFailure,
  type VersionOneFailureSource,
} from "./version-one-load-failure.ts";

type VersionOneRow = {
  readonly name: string;
  readonly source: VersionOneFailureSource;
  readonly failure: RunLoadFailure;
};

describe("mapVersionOneSourceToFailure, a failure the version 1 settings path names in version 2's words", () => {
  it.each<VersionOneRow>([
    {
      name: "the absent settings file",
      source: { kind: "selection-absent", repo: "/work/shop" },
      failure: { context: "settings", failure: { kind: "config-absent", repo: "/work/shop" } },
    },
    {
      name: "an unknown discipline",
      source: { kind: "unknown-discipline", address: "CD-99#loops" },
      failure: { context: "settings", failure: { kind: "unknown-check", address: "CD-99#loops" } },
    },
    {
      name: "an unknown clause",
      source: { kind: "unknown-clause", address: "CD-15#whiles" },
      failure: { context: "settings", failure: { kind: "unknown-check", address: "CD-15#whiles" } },
    },
    {
      name: "a judgement clause selected",
      source: { kind: "judgement-clause-selected", address: "CD-3#names" },
      failure: {
        context: "settings",
        failure: { kind: "review-only-listed", address: "CD-3#names" },
      },
    },
    {
      name: "a judgement clause listed",
      source: { kind: "judgement-clause-listed", address: "CD-3#names" },
      failure: {
        context: "settings",
        failure: { kind: "review-only-listed", address: "CD-3#names" },
      },
    },
    {
      name: "a duplicate clause",
      source: {
        kind: "duplicate-clause",
        address: "CD-15#loops",
        prefixedAddress: "hone/CD-15#loops",
      },
      failure: {
        context: "settings",
        failure: {
          kind: "duplicate-check",
          key: "checks",
          address: "CD-15#loops",
          prefixedAddress: "hone/CD-15#loops",
        },
      },
    },
    {
      name: "a missing runner",
      source: { kind: "runner-missing", mechanism: "walker" },
      failure: { context: "engines", failure: { kind: "engine-missing", engine: "walker" } },
    },
    {
      name: "an invalid runner",
      source: {
        kind: "runner-invalid",
        mechanism: "walker",
        fault: {
          kind: "module-unloadable",
          path: "/install/runner.ts",
          detail: "no runner export",
        },
      },
      failure: {
        context: "engines",
        failure: {
          kind: "engine-invalid",
          engine: "walker",
          fault: {
            kind: "module-unloadable",
            path: "/install/runner.ts",
            detail: "no runner export",
          },
        },
      },
    },
    {
      name: "a failed runner",
      source: {
        kind: "runner-failed",
        mechanism: "eslint",
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "ESLint exited 2" } },
        ],
      },
      failure: {
        context: "engines",
        failure: {
          kind: "engine-failed",
          engine: "eslint",
          failures: [
            { kind: "tool-failed", detail: { kind: "unconverted", text: "ESLint exited 2" } },
          ],
        },
      },
    },
  ])("names $name", ({ source, failure }) => {
    const named = mapVersionOneSourceToFailure({ source });

    expect(named).toEqual(failure);
  });
});
