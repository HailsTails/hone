import { describe, expect, it } from "vitest";

import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
  mapFailureToText,
} from "./failure-fields-table.ts";

const ENGINE_FIELDS: FailureFieldsTable<EngineFailure, { readonly lead: string }> = {
  "engine-missing": ({ failure, lead }) => [lead, failure.kind, failure.engine],
  "check-missing": ({ failure, lead }) => [lead, failure.kind, failure.address],
  "engine-invalid": ({ failure, lead }) => [lead, failure.kind, failure.fault.kind],
  "engine-failed": ({ failure, lead }) => [lead, failure.kind, failure.failures[0].kind],
};

describe("mapFailureToFields", () => {
  it("words a failure with the entry for its kind and the wording it is given", () => {
    const failure: EngineFailure = { kind: "engine-missing", engine: "eslint" };

    const fields = mapFailureToFields({
      table: ENGINE_FIELDS,
      wording: { failure, lead: "first" },
    });

    expect(fields).toEqual(["first", "engine-missing", "eslint"]);
  });

  it("words another kind with its own entry", () => {
    const failure: EngineFailure = {
      kind: "engine-invalid",
      engine: "walker",
      fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "no run" },
    };

    const fields = mapFailureToFields({ table: ENGINE_FIELDS, wording: { failure, lead: "next" } });

    expect(fields).toEqual(["next", "engine-invalid", "module-unloadable"]);
  });
});

describe("mapFailureToText", () => {
  it("puts a failure's fields on one line, in the order its entry gives them", () => {
    const failure: EngineFailure = { kind: "engine-missing", engine: "oxlint" };

    const text = mapFailureToText({ table: ENGINE_FIELDS, wording: { failure, lead: "then" } });

    expect(text).toBe("then engine-missing oxlint");
  });
});
