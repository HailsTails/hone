import { describe, expect, it } from "vitest";

import { COMMANDS_AFTERWARDS } from "../../../../domain/runner/checks-run-report.ts";
import { STALE_PROJECTION_STATES } from "../../../../domain/runner/runner-result-types.ts";
import { readDocumentFields } from "../../../content-files/document-fields.ts";
import {
  checksProjectResultSchema,
  namedChecksRunnerModuleSchema,
  namedChecksRunResultSchema,
  isChecksSliceProblemSchemaEqual,
  isFilesWithoutTypesSchemaEqual,
  isMisnamedRuleIdSchemaEqual,
  isProjectedFileSchemaEqual,
  misnamedRuleIdSchema,
} from "./checks-runner-module-schema.ts";

const REPORT = {
  hits: [
    {
      file: "src/a.ts",
      anchor: { line: 1, column: 7 },
      snippet: "export class A {}",
      check: "authored-class-or-this#class-keyword",
    },
  ],
  nativeExceptions: [
    {
      kind: "ignore",
      check: "authored-class-or-this#class-keyword",
      file: "src/gen.ts",
    },
  ],
  measured: [{ check: "authored-class-or-this#class-keyword", file: "src/a.ts" }],
  inapplicable: [],
  projection: "current",
  slices: [{ file: "packages/web/hone.eslint.mjs", state: "out-of-date" }],
  unprojectedFolders: [],
  misnamedRuleIds: [
    {
      kind: "version-1-id",
      ruleId: "hone/no-class-authoring",
      file: "src/a.ts",
      line: 2,
      text: "// eslint-disable-next-line hone/no-class-authoring",
      replacedBy: ["hone/authored-class-or-this#class-keyword"],
    },
  ],
};

describe("the checks runner's ties to its module schema", () => {
  it("declares each required runner capability and its projected kinds", () => {
    expect(namedChecksRunnerModuleSchema.shape).toEqual({
      conform: expect.anything(),
      fileScope: expect.anything(),
      project: expect.anything(),
      projectedKinds: expect.anything(),
      run: expect.anything(),
    });
  });

  it("holds the same slice problem, files without types, misnamed rule id and projected file as the types", () => {
    expect([
      isChecksSliceProblemSchemaEqual,
      isFilesWithoutTypesSchemaEqual,
      isMisnamedRuleIdSchemaEqual,
      isProjectedFileSchemaEqual,
    ]).toEqual([true, true, true, true]);
  });
});

const MISNAMED_SITE = {
  ruleId: "hone/no-class-authoring",
  file: "src/a.ts",
  line: 2,
  text: "// eslint-disable-next-line hone/no-class-authoring",
};

describe("misnamedRuleIdSchema", () => {
  it("accepts a version 1 id naming the version 2 ids to write, and an id naming no check", () => {
    const versionOne = {
      kind: "version-1-id",
      ...MISNAMED_SITE,
      replacedBy: ["hone/a#first", "hone/a#second"],
    };
    const namesNoCheck = { kind: "names-no-check", ...MISNAMED_SITE };

    const parsedVersionOne = misnamedRuleIdSchema.safeParse(versionOne);
    const parsedNamesNoCheck = misnamedRuleIdSchema.safeParse(namesNoCheck);

    expect([parsedVersionOne, parsedNamesNoCheck]).toEqual([
      { success: true, data: versionOne },
      { success: true, data: namesNoCheck },
    ]);
  });

  it("rejects a version 1 id that names no version 2 id to write", () => {
    const empty = { kind: "version-1-id", ...MISNAMED_SITE, replacedBy: [] };
    const absent = { kind: "version-1-id", ...MISNAMED_SITE };
    const blank = { kind: "version-1-id", ...MISNAMED_SITE, replacedBy: [""] };

    const parsedEmpty = misnamedRuleIdSchema.safeParse(empty);
    const parsedAbsent = misnamedRuleIdSchema.safeParse(absent);
    const parsedBlank = misnamedRuleIdSchema.safeParse(blank);

    expect([parsedEmpty.success, parsedAbsent.success, parsedBlank.success]).toEqual([
      false,
      false,
      false,
    ]);
  });

  it("rejects an id naming no check that carries a version 2 id", () => {
    const id = { kind: "names-no-check", ...MISNAMED_SITE, replacedBy: ["hone/a#first"] };

    const parsed = misnamedRuleIdSchema.safeParse(id);

    expect(parsed.success).toBe(false);
  });
});

describe("namedChecksRunnerModuleSchema", () => {
  it("accepts a module exporting the native exception kinds it projects, a run, a conform and a project", () => {
    const module = {
      fileScope: "tracked",
      projectedKinds: ["config-override", "inline-disable"],
      run: () => Promise.resolve(undefined),
      conform: () => Promise.resolve(undefined),
      project: () => Promise.resolve(undefined),
    };

    const parsed = namedChecksRunnerModuleSchema.safeParse(module);

    expect(parsed.success).toBe(true);
  });

  it("rejects a module whose run is not a function", () => {
    const module = {
      fileScope: "tracked",
      projectedKinds: [],
      run: "run",
      conform: () => Promise.resolve(undefined),
      project: () => Promise.resolve(undefined),
    };

    const parsed = namedChecksRunnerModuleSchema.safeParse(module);

    expect(parsed.success).toBe(false);
  });

  it("rejects a module with no conform, at the conform key", () => {
    const module = {
      fileScope: "tracked",
      projectedKinds: [],
      run: () => Promise.resolve(undefined),
      project: () => Promise.resolve(undefined),
    };

    const parsed = namedChecksRunnerModuleSchema.safeParse(module);

    expect(parsed.error).toHaveProperty("issues.0.path", ["conform"]);
  });

  it("rejects a module whose conform is not a function", () => {
    const module = {
      fileScope: "tracked",
      projectedKinds: [],
      run: () => Promise.resolve(undefined),
      conform: "conform",
      project: () => Promise.resolve(undefined),
    };

    const parsed = namedChecksRunnerModuleSchema.safeParse(module);

    expect(parsed.success).toBe(false);
  });

  it("rejects a module with no project, at the project key", () => {
    const module = {
      fileScope: "tracked",
      projectedKinds: [],
      run: () => Promise.resolve(undefined),
      conform: () => Promise.resolve(undefined),
    };

    const parsed = namedChecksRunnerModuleSchema.safeParse(module);

    expect(parsed.error).toHaveProperty("issues.0.path", ["project"]);
  });

  it("rejects a module whose project is not a function", () => {
    const module = {
      fileScope: "tracked",
      projectedKinds: [],
      run: () => Promise.resolve(undefined),
      conform: () => Promise.resolve(undefined),
      project: "project",
    };

    const parsed = namedChecksRunnerModuleSchema.safeParse(module);

    expect(parsed.success).toBe(false);
  });
});

describe("checksProjectResultSchema", () => {
  it("names the field refused in an entry to write", () => {
    const document = { outcome: "ok", value: [{ kind: "write", file: "eslint.config.mjs" }] };

    const read = readDocumentFields({ schema: checksProjectResultSchema, document });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path: ["value", 0, "text"], refusal: { kind: "missing" } }],
    });
  });

  it("accepts entries to write and remove, keeping every field", () => {
    const projected = {
      outcome: "ok",
      value: [
        { kind: "write", file: "hone.eslint.mjs", text: "export default [];\n" },
        { kind: "remove", file: "hone.eslint.ts" },
      ],
    };

    const parsed = checksProjectResultSchema.safeParse(projected);

    expect(parsed).toEqual({ success: true, data: projected });
  });

  it.each([
    { kind: "replace", file: "hone.eslint.ts" },
    { kind: "remove", file: "hone.eslint.ts", text: "unexpected" },
    { kind: "write", file: "hone.eslint.ts" },
    { file: "hone.eslint.ts", text: "export {};" },
  ])("rejects an invalid projection entry %#", (entry) => {
    const parsed = checksProjectResultSchema.safeParse({ outcome: "ok", value: [entry] });

    expect(parsed.success).toBe(false);
  });

  it("accepts a runner failure", () => {
    const failed = {
      outcome: "failed",
      error: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "disk full" } }],
    };

    const parsed = checksProjectResultSchema.safeParse(failed);

    expect(parsed).toEqual({ success: true, data: failed });
  });

  it("rejects the retired configuration roots failure", () => {
    const notReady = {
      outcome: "failed",
      error: [
        {
          kind: "not-ready-yet",
          what: { thing: "eslint-config-roots", paths: ["packages/web"] },
        },
      ],
    };

    const parsed = checksProjectResultSchema.safeParse(notReady);

    expect(parsed.success).toBe(false);
  });

  it("rejects a value that is not a list of files to write", () => {
    const projected = { outcome: "ok", value: "written" };

    const parsed = checksProjectResultSchema.safeParse(projected);

    expect(parsed.success).toBe(false);
  });
});

describe("namedChecksRunResultSchema", () => {
  it("accepts a report naming checks and misnamed rule ids, keeping every field", () => {
    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: REPORT });

    expect(parsed).toEqual({
      success: true,
      data: { outcome: "ok", value: REPORT },
    });
  });

  it("accepts a runner failure", () => {
    const failed = {
      outcome: "failed",
      error: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "ESLint stopped" } }],
    };

    const parsed = namedChecksRunResultSchema.safeParse(failed);

    expect(parsed).toEqual({ success: true, data: failed });
  });

  it("names a slice's state when it is not one Hone knows", () => {
    const slices = [{ file: "packages/web/hone.eslint.mjs", state: "not-applied" }];
    const document = { outcome: "ok", value: { ...REPORT, slices } };

    const read = readDocumentFields({ schema: namedChecksRunResultSchema, document });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["value", "slices", 0, "state"],
          refusal: { kind: "value-not-allowed", allowed: expect.any(Array) },
        },
      ],
    });
  });

  it("requires the folders the projection does not reach", () => {
    const { unprojectedFolders: _folders, ...withoutFolders } = REPORT;

    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: withoutFolders });

    expect(parsed.success).toBe(false);
  });

  it("rejects the retired configuration roots failure", () => {
    const failed = {
      outcome: "failed",
      error: [
        {
          kind: "not-ready-yet",
          what: { thing: "eslint-config-roots", paths: ["packages/web"] },
        },
      ],
    };

    const parsed = namedChecksRunResultSchema.safeParse(failed);

    expect(parsed.success).toBe(false);
  });

  it("accepts a report naming the files whose types were not read, for each reason", () => {
    const report = {
      ...REPORT,
      withoutTypes: [
        { reason: "no-tsconfig", file: "tools/build.ts" },
        {
          reason: "options-off",
          check: "condition-already-decided#always-one-way",
          tsconfig: "tsconfig.json",
          options: ["strictNullChecks", "noUncheckedIndexedAccess"],
          files: 3,
        },
        { reason: "tsconfig-invalid", tsconfig: "tsconfig.json", detail: "TS5102", files: 3 },
        { reason: "program-failed", detail: "out of memory", files: 2 },
      ],
    };

    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

    expect(parsed).toEqual({ success: true, data: { outcome: "ok", value: report } });
  });

  it("rejects a tsconfig said to leave options off that names none", () => {
    const report = {
      ...REPORT,
      withoutTypes: [
        {
          reason: "options-off",
          check: "condition-already-decided#always-one-way",
          tsconfig: "tsconfig.json",
          options: [],
          files: 3,
        },
      ],
    };

    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

    expect(parsed.success).toBe(false);
  });

  it.each([
    { reason: "tsconfig-invalid", tsconfig: "tsconfig.json", detail: "TS5102", files: 0 },
    {
      reason: "options-off",
      check: "condition-already-decided#always-one-way",
      tsconfig: "tsconfig.json",
      options: ["strictNullChecks"],
      files: 0,
    },
  ])("rejects a tsconfig that left no file without types as $reason", (withoutTypes) => {
    const report = { ...REPORT, withoutTypes: [withoutTypes] };

    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

    expect(parsed.success).toBe(false);
  });

  it("rejects a misnamed rule id of an unknown kind", () => {
    const report = {
      ...REPORT,
      misnamedRuleIds: [{ ...REPORT.misnamedRuleIds[0], kind: "misspelt" }],
    };

    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

    expect(parsed.success).toBe(false);
  });

  it("refuses a root file when there is no root projection", () => {
    const report = { ...REPORT, projection: "none", projectionFile: "hone.oxlint.json" };

    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

    expect(parsed.success).toBe(false);
  });

  it("rejects a report that leaves out the misnamed rule ids", () => {
    const { misnamedRuleIds: _left, ...withoutMisnamed } = REPORT;

    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: withoutMisnamed });

    expect(parsed.success).toBe(false);
  });

  it("rejects a report that leaves out the slice problems", () => {
    const { slices: _left, ...withoutSlices } = REPORT;

    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: withoutSlices });

    expect(parsed.success).toBe(false);
  });

  it("rejects a slice problem in a state that is not a slice state", () => {
    const report = {
      ...REPORT,
      slices: [{ file: "packages/web/hone.eslint.mjs", state: "stale" }],
    };

    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

    expect(parsed.success).toBe(false);
  });

  it("keeps the folders the projection does not reach as report metadata", () => {
    const report = {
      ...REPORT,
      projection: "not-included",
      projectionFile: "hone.eslint.mjs",
      recovery: { kind: "engine-instructions", detail: "include the projected rules last" },
      slices: [
        {
          file: "pkg/hone.eslint.mjs",
          state: "unconfigured",
          recovery: {
            kind: "engine-instructions",
            detail: "add a configuration",
            afterwards: "check",
          },
        },
      ],
      unprojectedFolders: [{ folder: "pkg/src", selectionFolder: "pkg" }],
    };

    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

    expect(parsed).toEqual({ success: true, data: { outcome: "ok", value: report } });
  });

  it("decodes an obsolete output as its own file", () => {
    const report = {
      ...REPORT,
      slices: [{ file: "packages/web/hone.eslint.ts", state: "left-over" }],
    };

    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

    expect(parsed).toEqual({
      success: true,
      data: { outcome: "ok", value: report },
    });
  });

  it("rejects the slice states that only a version 1 runner reports", () => {
    const notApplied = {
      ...REPORT,
      slices: [{ file: "packages/web/hone.eslint.mjs", state: "not-applied" }],
    };
    const nested = {
      ...REPORT,
      slices: [{ file: "packages/web/hone.eslint.mjs", state: "nested-configuration" }],
    };

    const parsedNotApplied = namedChecksRunResultSchema.safeParse({
      outcome: "ok",
      value: notApplied,
    });
    const parsedNested = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: nested });

    expect([parsedNotApplied.success, parsedNested.success]).toEqual([false, false]);
  });

  it("accepts a package file that is missing, out of date, or that nothing loads", () => {
    const report = {
      ...REPORT,
      slices: [
        { file: "packages/a/hone.eslint.mjs", state: "missing" },
        { file: "packages/b/hone.eslint.mjs", state: "out-of-date" },
        {
          file: "packages/c/hone.eslint.mjs",
          state: "unconfigured",
          recovery: {
            kind: "engine-instructions",
            detail: "packages/c has no eslint configuration file on disk",
            afterwards: "check",
          },
        },
        {
          file: "packages/d/hone.oxlint.json",
          state: "not-included",
          recovery: { kind: "engine-instructions", detail: "extend ./hone.oxlint.json last" },
        },
      ],
    };

    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

    expect(parsed).toEqual({
      success: true,
      data: { outcome: "ok", value: report },
    });
  });
});

it("carries the engine's instructions on a projection not included", () => {
  const report = {
    ...REPORT,
    projection: "not-included",
    projectionFile: "hone.eslint.mjs",
    recovery: { kind: "engine-instructions", detail: "spread hone.eslint.mjs last" },
  };

  const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

  expect(parsed).toEqual({ success: true, data: { outcome: "ok", value: report } });
});

it("rejects a slice nothing loads whose instructions name a step other than project or check afterwards", () => {
  const report = {
    ...REPORT,
    slices: [
      {
        file: "packages/c/hone.eslint.mjs",
        state: "unconfigured",
        recovery: {
          kind: "engine-instructions",
          detail: "packages/c has no configuration",
          afterwards: "lint",
        },
      },
    ],
  };

  const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

  expect(parsed.success).toBe(false);
});

it("rejects a slice nothing loads whose instructions do not say what comes afterwards", () => {
  const report = {
    ...REPORT,
    slices: [
      {
        file: "packages/c/hone.eslint.mjs",
        state: "unconfigured",
        recovery: { kind: "engine-instructions", detail: "packages/c has no configuration" },
      },
    ],
  };

  const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

  expect(parsed.success).toBe(false);
});

it("preserves valid inapplicability across the runner boundary", () => {
  const inapplicable = [{ check: "authored-class-or-this#class-keyword", file: "src/readme.md" }];
  const input = { outcome: "ok", value: { ...REPORT, inapplicable } };

  const parsed = namedChecksRunResultSchema.safeParse(input);

  expect(parsed).toEqual({ success: true, data: input });
});

it.each(STALE_PROJECTION_STATES)("accepts a slice problem whose file is %s", (state) => {
  const report = { ...REPORT, slices: [{ file: "packages/a/hone.eslint.mjs", state }] };

  const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

  expect(parsed).toEqual({ success: true, data: { outcome: "ok", value: report } });
});

it.each(STALE_PROJECTION_STATES)("accepts a report whose projection is %s", (projection) => {
  const report = { ...REPORT, projection, projectionFile: "hone.eslint.mjs" };

  const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

  expect(parsed).toEqual({ success: true, data: { outcome: "ok", value: report } });
});

it.each(COMMANDS_AFTERWARDS)(
  "accepts a slice nothing loads whose instructions name %s afterwards",
  (afterwards) => {
    const report = {
      ...REPORT,
      slices: [
        {
          file: "packages/c/hone.eslint.mjs",
          state: "unconfigured",
          recovery: { kind: "engine-instructions", detail: "add a configuration", afterwards },
        },
      ],
    };

    const parsed = namedChecksRunResultSchema.safeParse({ outcome: "ok", value: report });

    expect(parsed).toEqual({ success: true, data: { outcome: "ok", value: report } });
  },
);
