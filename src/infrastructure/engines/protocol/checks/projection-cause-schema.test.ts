import { describe, expect, it } from "vitest";

import { notIncludedCauseSchema, unconfiguredCauseSchema } from "./projection-cause-schema.ts";

describe("notIncludedCauseSchema", () => {
  it.each([
    { kind: "eslint-file-outside-projection" },
    { kind: "eslint-rule-unconfigured", ruleId: "hone/parameter-count" },
    {
      kind: "eslint-recorded-rule-on",
      recordedFile: "src/wide.ts",
      ruleId: "hone/parameter-count",
    },
    {
      kind: "eslint-recorded-rule-unconfigured",
      recordedFile: "src/wide.ts",
      ruleId: "hone/parameter-count",
    },
    { kind: "oxlint-projection-not-extended" },
    {
      kind: "oxlint-override-after-projection",
      config: "packages/web/.oxlintrc.json",
      rules: ["max-params"],
      files: ["src/wide.ts"],
    },
  ])("reads $kind back with its data", (cause) => {
    const parsed = notIncludedCauseSchema.safeParse(cause);

    expect(parsed).toEqual({ success: true, data: cause });
  });

  it.each([
    {
      kind: "eslint-recorded-rule-on",
      recordedFile: "../wide.ts",
      ruleId: "hone/parameter-count",
    },
    {
      kind: "eslint-recorded-rule-unconfigured",
      recordedFile: "../wide.ts",
      ruleId: "hone/parameter-count",
    },
    {
      kind: "oxlint-override-after-projection",
      config: "../.oxlintrc.json",
      rules: ["max-params"],
      files: ["src/wide.ts"],
    },
  ])("refuses a path outside the repository for $kind", (cause) => {
    const parsed = notIncludedCauseSchema.safeParse(cause);

    expect(parsed.success).toBe(false);
  });

  it.each([
    { kind: "eslint-file-outside-projection", detail: "left out" },
    { kind: "eslint-rule-unconfigured", ruleId: "hone/parameter-count", detail: "left out" },
    {
      kind: "eslint-recorded-rule-on",
      recordedFile: "src/wide.ts",
      ruleId: "hone/parameter-count",
      detail: "left out",
    },
    {
      kind: "eslint-recorded-rule-unconfigured",
      recordedFile: "src/wide.ts",
      ruleId: "hone/parameter-count",
      detail: "left out",
    },
    { kind: "oxlint-projection-not-extended", detail: "left out" },
    {
      kind: "oxlint-override-after-projection",
      config: ".oxlintrc.json",
      rules: ["max-params"],
      files: ["src/wide.ts"],
      detail: "left out",
    },
  ])("refuses a field $kind doesn't declare", (cause) => {
    const parsed = notIncludedCauseSchema.safeParse(cause);

    expect(parsed.success).toBe(false);
  });
});

describe("unconfiguredCauseSchema", () => {
  it.each([{ kind: "eslint-config-absent" }, { kind: "oxlint-config-untracked" }])(
    "reads $kind back",
    (cause) => {
      const parsed = unconfiguredCauseSchema.safeParse(cause);

      expect(parsed).toEqual({ success: true, data: cause });
    },
  );

  it.each([
    { kind: "eslint-config-absent", detail: "absent" },
    { kind: "oxlint-config-untracked", detail: "untracked" },
  ])("refuses a field $kind doesn't declare", (cause) => {
    const parsed = unconfiguredCauseSchema.safeParse(cause);

    expect(parsed.success).toBe(false);
  });
});
