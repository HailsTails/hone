import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import { bindCheck } from "../../../../../domain/runner/check-binding.ts";
import { mapCommittedToCurrency } from "../../../../../domain/runner/projection-currency.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import type { Tsconfig } from "../../../protocol/toolchain/typescript-compiler.ts";
import { createProjectionPlanner, createProjectionPlan } from "./project.ts";

const UNCONFIGURED_REQUEST = {
  installRoot: absolutePathSchema.parse("/install"),
  uncheckedPaths: [],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  layers: [],
  generated: [],
  fixtures: [],
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
} satisfies Partial<Parameters<typeof createProjectionPlan>[0]>;

describe("createProjectionPlan", () => {
  it("turns a strict rule off only under the loose config and detects the option changing", async () => {
    const paths = { config: ".oxlintrc.json", strict: "app/a.ts", loose: "lib/b.ts" };
    assert(areRepoPaths(paths));
    const { config, strict, loose } = paths;
    const binding = bindCheck({
      ruleSet: TOOL_IDENTITY.ownRuleSet,
      engine: "oxlint",
      address: "condition-already-decided#always-one-way",
      anchor: { kind: "file" },
      pieceRoot: "/installed/always-one-way",
      settings: { rule: "typescript/no-unnecessary-condition" },
      settingValues: {},
      edition: FIRST_EDITION,
    });
    const request = {
      ...UNCONFIGURED_REQUEST,
      repoRoot: absolutePathSchema.parse("/repo"),
      trackedPaths: [config, strict, loose],
      files: [strict, loose],
      testFiles: DEFAULT_TEST_FILES,
      bindings: [binding],
    };
    const app = { files: new Set(["/repo/app/a.ts"]), references: [], optionsOff: [] };
    const lib = { files: new Set(["/repo/lib/b.ts"]), references: [], optionsOff: [] };
    const configs = new Map<string, Tsconfig>([
      ["/repo/app/tsconfig.json", app],
      ["/repo/lib/tsconfig.json", { ...lib, optionsOff: ["noUncheckedIndexedAccess"] }],
    ]);
    const updated = new Map(configs).set("/repo/lib/tsconfig.json", lib);
    const before = createProjectionPlanner(() =>
      Promise.resolve({ outcome: "ok", value: ({ path }) => configs.get(path) }),
    );
    const after = createProjectionPlanner(() =>
      Promise.resolve({ outcome: "ok", value: ({ path }) => updated.get(path) }),
    );

    const original = await before(request);
    const changed = await after(request);
    assert(original.outcome === "ok");
    assert(changed.outcome === "ok");
    const [written] = original.value.entries;
    const [projected] = changed.value.entries;
    assert(written !== undefined);
    assert(projected !== undefined);
    const currency = mapCommittedToCurrency({ projected, committed: written.text });

    expect(written.text).toBe(
      '{\n  "options": {\n    "typeAware": true\n  },\n  "jsPlugins": [],\n  "overrides": [\n    {\n      "files": [\n        "**/*.{ts,tsx,mts,cts}"\n      ],\n      "rules": {\n        "typescript/no-unnecessary-condition": [\n          "error"\n        ]\n      }\n    },\n    {\n      "files": [\n        "./lib/**"\n      ],\n      "rules": {\n        "typescript/no-unnecessary-condition": "off"\n      }\n    }\n  ]\n}\n',
    );
    expect(projected.text).toBe(
      '{\n  "options": {\n    "typeAware": true\n  },\n  "jsPlugins": [],\n  "overrides": [\n    {\n      "files": [\n        "**/*.{ts,tsx,mts,cts}"\n      ],\n      "rules": {\n        "typescript/no-unnecessary-condition": [\n          "error"\n        ]\n      }\n    }\n  ]\n}\n',
    );
    expect(currency).toBe("out-of-date");
  });

  it("writes only for configured roots when the repo has a package config and a former projection", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const packageFile = createRepoPath("packages/app/index.ts");
    assert(packageFile.outcome === "ok");
    const packageConfig = createRepoPath("packages/app/.oxlintrc.json");
    assert(packageConfig.outcome === "ok");
    const formerProjection = createRepoPath("packages/former/hone.oxlint.json");
    assert(formerProjection.outcome === "ok");
    const text =
      '{\n  "jsPlugins": [],\n  "overrides": [\n    {\n      "files": [\n        "**/*.{ts,tsx,mts,cts}"\n      ],\n      "rules": {}\n    }\n  ]\n}\n';

    const planned = await createProjectionPlan({
      repoRoot: repoRoot.value,
      ...UNCONFIGURED_REQUEST,
      trackedPaths: [packageConfig.value, formerProjection.value, packageFile.value],
      files: [packageFile.value],
      testFiles: DEFAULT_TEST_FILES,
      bindings: [],
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: {
        scopes: [
          {
            directory: "packages/app",
            config: "packages/app/.oxlintrc.json",
            file: "packages/app/hone.oxlint.json",
            files: ["packages/app/index.ts"],
            generated: { kind: "write", file: "packages/app/hone.oxlint.json", text },
          },
          {
            directory: "packages/former",
            config: undefined,
            file: "packages/former/hone.oxlint.json",
            files: [],
          },
        ],
        entries: [{ kind: "write", file: "packages/app/hone.oxlint.json", text }],
        rules: [],
      },
    });
  });

  it("fails as the tool, writing nothing, when two Oxlint configs govern one folder", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const first = createRepoPath("packages/app/.oxlintrc.json");
    assert(first.outcome === "ok");
    const second = createRepoPath("packages/app/oxlint.config.ts");
    assert(second.outcome === "ok");

    const planned = await createProjectionPlan({
      repoRoot: repoRoot.value,
      ...UNCONFIGURED_REQUEST,
      trackedPaths: [first.value, second.value],
      files: [],
      testFiles: DEFAULT_TEST_FILES,
      bindings: [],
    });

    expect(planned).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "oxlint-configs-share-folder", folder: "packages/app" },
      },
    });
  });

  it("turns a typed check off in the files the run doesn't check and in generated files", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = {
      config: ".oxlintrc.json",
      judged: "src/a.ts",
      generated: "client/api.ts",
      unchecked: "legacy/old.ts",
    };
    assert(areRepoPaths(paths));
    const { config, judged, generated, unchecked } = paths;
    const binding = bindCheck({
      ruleSet: TOOL_IDENTITY.ownRuleSet,
      engine: "oxlint",
      address: "failure-shaped-as-success#unhandled-promise",
      anchor: { kind: "file" },
      pieceRoot: "/installed/unhandled-promise",
      settings: { rule: "typescript/no-floating-promises" },
      settingValues: {},
      conventions: ["generated"],
      edition: FIRST_EDITION,
    });

    const planned = await createProjectionPlan({
      ...UNCONFIGURED_REQUEST,
      repoRoot: repoRoot.value,
      trackedPaths: [config, judged, generated, unchecked],
      files: [judged, generated],
      uncheckedPaths: [config, unchecked],
      testFiles: DEFAULT_TEST_FILES,
      generated: [{ files: ["client"], outsideParty: "the API's owner" }],
      bindings: [binding],
    });

    const text =
      '{\n  "options": {\n    "typeAware": true\n  },\n  "jsPlugins": [],\n  "overrides": [\n    {\n      "files": [\n        "**/*.{ts,tsx,mts,cts}"\n      ],\n      "rules": {\n        "typescript/no-floating-promises": [\n          "error"\n        ]\n      }\n    },\n    {\n      "files": [\n        "./client/**",\n        "./legacy/**"\n      ],\n      "rules": {\n        "typescript/no-floating-promises": "off"\n      }\n    }\n  ]\n}\n';
    const written = { kind: "write", file: "hone.oxlint.json", text };
    expect(planned).toEqual({
      outcome: "ok",
      value: {
        scopes: [
          {
            directory: undefined,
            config,
            file: "hone.oxlint.json",
            files: [judged, generated],
            generated: written,
          },
        ],
        entries: [written],
        rules: [
          {
            binding,
            rule: { kind: "typed", id: "typescript/no-floating-promises", options: [] },
          },
        ],
      },
    });
  });

  it("writes a scoped check's override from the run's test folders", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath(".oxlintrc.json");
    assert(config.outcome === "ok");
    const parameterCountCheck = {
      ruleSet: TOOL_IDENTITY.ownRuleSet,
      engine: "oxlint",
      address: "positional-parameters#parameter-count",
      anchor: { kind: "keyword", keyword: "function" },
      pieceRoot: "/installed/parameter-count",
      settings: { rule: "eslint/max-params" },
      settingValues: {},
      scope: "tests",
    } satisfies Omit<Parameters<typeof bindCheck>[0], "edition">;
    const text =
      '{\n  "jsPlugins": [],\n  "overrides": [\n    {\n      "files": [\n        "**/*.{ts,tsx,mts,cts}"\n      ],\n      "rules": {\n        "eslint/max-params": "off"\n      }\n    },\n    {\n      "files": [\n        "**/__tests__/**/*.{ts,tsx}",\n        "**/*.test.{ts,tsx}"\n      ],\n      "excludeFiles": [\n        "**/*.d.ts",\n        "**/*.d.mts",\n        "**/*.d.cts",\n        "**/node_modules/**",\n        "**/dist/**",\n        "**/build/**",\n        "**/coverage/**",\n        "**/.git/**",\n        "vendor/**"\n      ],\n      "rules": {\n        "eslint/max-params": [\n          "error",\n          {\n            "max": 2,\n            "countVoidThis": true\n          }\n        ]\n      }\n    }\n  ]\n}\n';
    const generated = { kind: "write", file: "hone.oxlint.json", text };

    const planned = await createProjectionPlan({
      repoRoot: repoRoot.value,
      ...UNCONFIGURED_REQUEST,
      trackedPaths: [config.value],
      files: [],
      testFiles: { suffixes: ["test"], folders: ["__tests__"], integrationSuffixes: [] },
      bindings: [bindCheck({ ...parameterCountCheck, edition: FIRST_EDITION })],
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: {
        scopes: [{ config: ".oxlintrc.json", file: "hone.oxlint.json", files: [], generated }],
        entries: [generated],
        rules: [
          {
            binding: {
              ruleSet: "hone",
              address: "positional-parameters#parameter-count",
              anchor: { kind: "keyword", keyword: "function" },
              pieceRoot: "/installed/parameter-count",
              settings: { rule: "eslint/max-params" },
              settingValues: {},
              edition: "1",
              scope: "tests",
              checkOptions: { kind: "parameter-count", maximumSlots: 2, voidReceiver: "count" },
              engine: "oxlint",
            },
            rule: {
              kind: "native",
              id: "eslint/max-params",
              options: [{ max: 2, countVoidThis: true }],
            },
          },
        ],
      },
    });
  });
});
