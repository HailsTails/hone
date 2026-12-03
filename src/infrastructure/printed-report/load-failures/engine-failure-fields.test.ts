import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import { mapEngineFailureToFields } from "./engine-failure-fields.ts";

type FieldsRow = { readonly failure: EngineFailure; readonly fields: readonly string[] };

describe("mapEngineFailureToFields", () => {
  it.each<FieldsRow>([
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
        failure: { kind: "tool-failed", detail: "ESLint exited 2" },
      },
      fields: ["engine-failed", "eslint", "tool-failed", "ESLint exited 2"],
    },
    {
      failure: {
        kind: "engine-failed",
        engine: "walker",
        failure: {
          kind: "file-unparseable",
          file: repoPathOf("src/a.ts"),
          detail: "line 1\nline 2",
        },
      },
      fields: ["engine-failed", "walker", "file-unparseable", "src/a.ts", "line 1\nline 2"],
    },
  ])("words $failure.kind", ({ failure, fields }) => {
    const worded = mapEngineFailureToFields({ failure });

    expect(worded).toEqual(fields);
  });
});
