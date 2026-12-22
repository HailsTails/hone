import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import { mapEngineFailureToFields } from "./engine-failure-fields.ts";

describe("mapEngineFailureToFields", () => {
  it.each<{ readonly failure: EngineFailure; readonly fields: readonly string[] }>([
    {
      failure: { kind: "engine-missing", engine: "eslint" },
      fields: ["engine-missing", "eslint"],
    },
    {
      failure: { kind: "engine-invalid", engine: "walker", detail: "no runner export" },
      fields: ["engine-invalid", "walker", "no runner export"],
    },
    {
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [{ kind: "tool-failed", detail: "ESLint exited 2" }],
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
    const failure: EngineFailure = {
      kind: "engine-failed",
      engine: "walker",
      failures: [{ kind: "file-unparseable", file: file.value, detail: "line 1\nline 2" }],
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
