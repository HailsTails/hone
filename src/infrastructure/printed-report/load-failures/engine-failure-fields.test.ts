import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import {
  type EachEngineFailure,
  mapEngineFailureToEachFailure,
  mapEngineFailureToFields,
} from "./engine-failure-fields.ts";

describe("mapEngineFailureToFields", () => {
  it.each<{ readonly failure: EachEngineFailure; readonly fields: readonly string[] }>([
    {
      failure: { kind: "engine-missing", engine: "eslint" },
      fields: ["engine-missing", "eslint"],
    },
    {
      failure: { kind: "check-missing", address: "loop-keyword#loops", engine: "walker" },
      fields: ["check-missing", "loop-keyword#loops", "walker"],
    },
    {
      failure: {
        kind: "engine-invalid",
        engine: "walker",
        fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "ENOENT" },
      },
      fields: ["engine-invalid", "walker", expect.stringContaining("/install/runner.ts"), "ENOENT"],
    },
    {
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failure: { kind: "tool-failed", detail: { kind: "unconverted", text: "ESLint exited 2" } },
      },
      fields: ["engine-failed", "eslint", "tool-failed", "ESLint exited 2"],
    },
  ])("words $failure.kind", ({ failure, fields }) => {
    const worded = mapEngineFailureToFields({ failure });

    expect(worded).toEqual(fields);
  });

  it("words an engine failing on an unparseable file", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const failure: EachEngineFailure = {
      kind: "engine-failed",
      engine: "walker",
      failure: { kind: "file-unparseable", file: file.value, detail: "line 1\nline 2" },
    };

    const worded = mapEngineFailureToFields({ failure });

    expect(worded).toEqual([
      "engine-failed",
      "walker",
      "file-unparseable",
      "src/a.ts",
      "line 1\nline 2",
    ]);
  });
});

describe("mapEngineFailureToEachFailure", () => {
  it("keeps an engine failure that holds no runner failures whole", () => {
    const failure = { kind: "engine-missing", engine: "oxlint" } as const;

    const each = mapEngineFailureToEachFailure(failure);

    expect(each).toEqual([{ kind: "engine-missing", engine: "oxlint" }]);
  });

  it("gives each runner failure of a failed engine its own failure, in order", () => {
    const failure = {
      kind: "engine-failed",
      engine: "eslint",
      failures: [
        { kind: "tool-failed", detail: { kind: "unconverted", text: "first" } },
        { kind: "tool-failed", detail: { kind: "unconverted", text: "second" } },
      ],
    } as const;

    const each = mapEngineFailureToEachFailure(failure);

    expect(each).toEqual([
      {
        kind: "engine-failed",
        engine: "eslint",
        failure: { kind: "tool-failed", detail: { kind: "unconverted", text: "first" } },
      },
      {
        kind: "engine-failed",
        engine: "eslint",
        failure: { kind: "tool-failed", detail: { kind: "unconverted", text: "second" } },
      },
    ]);
  });
});
