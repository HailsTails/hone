import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../../domain/rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../../../domain/rule-set/rule-set-facts.ts";
import type { LintCheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import { DEFAULT_TEST_FILES } from "../../../../domain/settings/test-files.ts";
import { absolutePathSchema } from "../../../content-files/absolute-path.ts";
import { FIRST_EDITION } from "../../../content-files/edition.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import { createProjectionPlan } from "./projection/project.ts";
import { UNTYPED_RULES } from "./rule-type-need.ts";
import { createOxlintRunner } from "./runner.ts";
import type { ConfiguredOxlintResult, runConfiguredOxlint } from "./toolchain/configured-oxlint.ts";
import type { LoadTypedOxlint } from "./toolchain/load-typed-oxlint.ts";
import type { RunOxlint } from "./toolchain/oxlint-port.ts";
import type { readOxlintToolchain } from "./toolchain/oxlint-toolchain.ts";
import type { ReadTypeAwareRules } from "./toolchain/type-aware-rules.ts";
import { NOTHING_TYPED } from "./toolchain/typed-oxlint.ts";

const REPO_ROOT = "/repo";

const INSTALL_ROOT = absolutePathSchema.parse(
  createDefaultPathPort({}).join({ segments: [import.meta.dirname, "../../../../.."] }),
);

const EXPLICIT_ANY_BINDING = {
  ruleSet: TOOL_RULE_SET,
  engine: "oxlint",
  pieceRoot: "/hone",
  settingValues: {},
  address: "untyped-value#explicit-any",
  checkOptions: { kind: "piece" },
  anchor: { kind: "keyword", keyword: "any" },
  settings: { rule: "typescript/no-explicit-any" },
} satisfies Omit<LintCheckBinding, "edition">;

const PARAMETER_COUNT_BINDING = {
  ruleSet: TOOL_RULE_SET,
  engine: "oxlint",
  pieceRoot: "/hone",
  settingValues: {},
  address: "positional-parameters#parameter-count",
  checkOptions: { kind: "parameter-count", maximumSlots: 2, voidReceiver: "count" },
  anchor: { kind: "keyword", keyword: "function" },
  settings: { rule: "eslint/max-params" },
} satisfies Omit<LintCheckBinding, "edition">;

const PARAMETER_COUNT_PROJECTION =
  '{\n  "jsPlugins": [],\n  "overrides": [\n    {\n      "files": [\n        "**/*.{ts,tsx,mts,cts}"\n      ],\n      "rules": {\n        "eslint/max-params": [\n          "error",\n          {\n            "max": 2,\n            "countVoidThis": true\n          }\n        ]\n      }\n    }\n  ]\n}\n';

const NAMING_BINDING = {
  address: "name-off-its-casing#naming-convention",
  checkOptions: { kind: "piece" },
  ruleSet: TOOL_RULE_SET,
  engine: "oxlint",
  anchor: { kind: "keyword", keyword: "identifier" },
  pieceRoot: "/hone/naming-convention",
  settings: {
    rule: "naming-convention",
    module: "naming-plugin.ts",
    pluginNamespace: "hone-name-off-its-casing-naming-convention",
    peer: "typescript-eslint",
  },
  settingValues: {},
} satisfies Omit<LintCheckBinding, "edition">;

const PLAIN_RUN_REQUEST = {
  installRoot: INSTALL_ROOT,
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: DEFAULT_TEST_FILES,
  layers: [],
  generated: [],
  fixtures: [],
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  uncheckedPaths: [],
} satisfies Omit<NamedEngineRunRequest, "judged" | "trackedPaths" | "repoRoot">;

const INCLUDED_WITH_ONE_SITE = {
  state: "included",
  linted: ["src/value.ts"],
  sites: [{ rule: "typescript/no-explicit-any", index: 0, line: 1, column: 11, spanText: "any" }],
  disables: [],
} satisfies ConfiguredOxlintResult;

const REPORTED_NOTHING = {
  projection: "current",
  projectionFile: "hone.oxlint.json",
  slices: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  hits: [],
  measured: [],
  inapplicable: [],
  nativeExceptions: [],
};

const LOADS_NOTHING_TYPED: LoadTypedOxlint = () =>
  Promise.resolve({ outcome: "ok", value: () => NOTHING_TYPED });

const FLOATING_PROMISE_BINDING = {
  ...EXPLICIT_ANY_BINDING,
  address: "unhandled-promise#floating-promise",
  settings: { rule: "typescript/no-floating-promises" },
  edition: FIRST_EDITION,
} satisfies LintCheckBinding;

const LISTS_TYPE_AWARE_RULES: ReadTypeAwareRules = () => ({
  outcome: "ok",
  value: new Set(["typescript/no-floating-promises"]),
});

describe("createOxlintRunner", () => {
  it("supplies the reason an unconfigured scope could not be measured", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath("src/value.ts");
    assert(file.outcome === "ok");
    const runner = createOxlintRunner({
      lint: vi.fn<RunOxlint>(),
      configured: vi.fn<typeof runConfiguredOxlint>(),
      readToolchain: vi.fn<typeof readOxlintToolchain>(),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi.fn<FileTextPort["read"]>(),
      },
    });

    const report = await runner.run({
      ...PLAIN_RUN_REQUEST,
      repoRoot: repoRoot.value,
      trackedPaths: [file.value],
      judged: [
        { binding: { ...EXPLICIT_ANY_BINDING, edition: firstEdition.value }, files: [file.value] },
        {
          binding: { ...PARAMETER_COUNT_BINDING, edition: firstEdition.value },
          files: [file.value],
        },
      ],
    });

    expect(report).toEqual({
      outcome: "ok",
      value: {
        projection: "none",
        slices: [
          {
            file: "hone.oxlint.json",
            state: "unconfigured",
            cause: { kind: "oxlint-config-untracked" },
          },
        ],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [],
        measured: [],
        inapplicable: [],
        nativeExceptions: [],
      },
    });
  });

  it.each([
    { manifest: '{"scripts":{"lint":"oxlint ."}}', exceptions: [] },
    {
      manifest: '{"scripts":{"lint":"node_modules/.bin/oxlint -A max-params ."}}',
      exceptions: [
        {
          check: "positional-parameters#parameter-count",
          kind: "command-line-option",
          location: "package.json",
          script: "lint",
          option: "-A max-params",
          cause: { kind: "weakens-run" },
        },
      ],
    },
    {
      manifest: '{"scripts":{"lint":"oxlint --config alternate.json ."}}',
      exceptions: [
        {
          check: "untyped-value#explicit-any",
          kind: "command-line-option",
          location: "package.json",
          script: "lint",
          option: "--config alternate.json",
          cause: { kind: "weakens-run" },
        },
        {
          check: "positional-parameters#parameter-count",
          kind: "command-line-option",
          location: "package.json",
          script: "lint",
          option: "--config alternate.json",
          cause: { kind: "weakens-run" },
        },
      ],
    },
    {
      manifest: '{"scripts":{"lint":"echo $(oxlint .)"}}',
      exceptions: [
        {
          check: "untyped-value#explicit-any",
          kind: "command-line-option",
          location: "package.json",
          script: "lint",
          option: "echo $(oxlint .)",
          cause: { kind: "unreadable-form", command: "oxlint", form: "command-substitution" },
        },
        {
          check: "positional-parameters#parameter-count",
          kind: "command-line-option",
          location: "package.json",
          script: "lint",
          option: "echo $(oxlint .)",
          cause: { kind: "unreadable-form", command: "oxlint", form: "command-substitution" },
        },
      ],
    },
  ])("observes native script options in $manifest", async ({ manifest, exceptions }) => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath("src/value.ts");
    assert(file.outcome === "ok");
    const packageFile = createRepoPath("package.json");
    assert(packageFile.outcome === "ok");
    const config = createRepoPath(".oxlintrc.json");
    assert(config.outcome === "ok");
    const runner = createOxlintRunner({
      lint: vi.fn<RunOxlint>(),
      configured: vi.fn<typeof runConfiguredOxlint>(),
      readToolchain: vi.fn<typeof readOxlintToolchain>(),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "ok",
          value: manifest,
        }),
      },
    });

    const report = await runner.run({
      ...PLAIN_RUN_REQUEST,
      repoRoot: repoRoot.value,
      trackedPaths: [packageFile.value, file.value, config.value],
      judged: [
        { binding: { ...EXPLICIT_ANY_BINDING, edition: firstEdition.value }, files: [file.value] },
        {
          binding: { ...PARAMETER_COUNT_BINDING, edition: firstEdition.value },
          files: [file.value],
        },
      ],
    });

    expect(report).toEqual({
      outcome: "ok",
      value: {
        projection: "out-of-date",
        projectionFile: "hone.oxlint.json",
        slices: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [],
        measured: [],
        inapplicable: [],
        nativeExceptions: exceptions,
      },
    });
  });

  it("maps Oxlint sites to named source cases by index", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileName = createRepoPath("src/value.ts");
    assert(fileName.outcome === "ok");
    const binding: LintCheckBinding = {
      address: "untyped-value#explicit-any",
      checkOptions: { kind: "piece" },
      ruleSet: TOOL_RULE_SET,
      engine: "oxlint",
      anchor: { kind: "keyword", keyword: "any" },
      pieceRoot: "/hone/explicit-any",
      settings: { rule: "typescript/no-explicit-any" },
      settingValues: {},
      edition: firstEdition.value,
    };
    const cases = [
      { name: "explicit", fileName: fileName.value, source: "let value: any;", expectedLines: [1] },
      {
        name: "unknown",
        fileName: fileName.value,
        source: "let value: unknown;",
        expectedLines: [],
      },
    ];
    const lint = vi.fn<RunOxlint>().mockResolvedValue({
      outcome: "ok",
      value: [
        { rule: "typescript/no-explicit-any", index: 0, line: 1, column: 12, spanText: "any" },
      ],
    });

    const report = await createOxlintRunner({
      lint,
      configured: vi.fn<typeof runConfiguredOxlint>(),
      readToolchain: vi.fn<typeof readOxlintToolchain>().mockReturnValue({
        outcome: "ok",
        value: "/oxlint",
      }),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      },
    }).conform({ bindings: [binding], cases });

    expect(lint).toHaveBeenCalledWith({
      cli: "/oxlint",
      resolveFrom: expect.not.stringContaining("/hone/explicit-any"),
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: cases,
    });
    expect(report).toEqual({
      outcome: "ok",
      value: [
        { check: "untyped-value#explicit-any", caseName: "explicit", flaggedLines: [1] },
        { check: "untyped-value#explicit-any", caseName: "unknown", flaggedLines: [] },
      ],
    });
  });

  it("lints nothing and refuses, naming the case, when a case brings files alongside", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileName = createRepoPath("src/value.ts");
    const otherFile = createRepoPath("src/other.ts");
    assert(fileName.outcome === "ok");
    assert(otherFile.outcome === "ok");
    const binding: LintCheckBinding = {
      address: "untyped-value#explicit-any",
      checkOptions: { kind: "piece" },
      ruleSet: TOOL_RULE_SET,
      engine: "oxlint",
      anchor: { kind: "keyword", keyword: "any" },
      pieceRoot: "/hone/explicit-any",
      settings: { rule: "typescript/no-explicit-any" },
      settingValues: {},
      edition: firstEdition.value,
    };
    const cases = [
      {
        name: "explicit beside another file",
        fileName: fileName.value,
        source: "let value: any;",
        expectedLines: [1],
        alongside: [{ fileName: otherFile.value, source: "let other: any;" }],
      },
    ] as const;
    const lint = vi.fn<RunOxlint>();
    const readToolchain = vi.fn<typeof readOxlintToolchain>();

    const report = await createOxlintRunner({
      lint,
      configured: vi.fn<typeof runConfiguredOxlint>(),
      readToolchain,
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      },
    }).conform({ bindings: [binding], cases });

    expect(report).toEqual({
      outcome: "failed",
      error: [{ kind: "case-alongside-unsupported", caseName: "explicit beside another file" }],
    });
    expect(readToolchain).not.toHaveBeenCalled();
    expect(lint).not.toHaveBeenCalled();
  });

  it("lints several checks with distinct rules in one Oxlint run, giving each check its own rule's lines", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileName = createRepoPath("src/value.ts");
    assert(fileName.outcome === "ok");
    const explicitAny: LintCheckBinding = {
      address: "untyped-value#explicit-any",
      checkOptions: { kind: "piece" },
      ruleSet: TOOL_RULE_SET,
      engine: "oxlint",
      anchor: { kind: "keyword", keyword: "any" },
      pieceRoot: "/hone/explicit-any",
      settings: { rule: "typescript/no-explicit-any" },
      settingValues: {},
      edition: firstEdition.value,
    };
    const maxParams: LintCheckBinding = {
      ...explicitAny,
      address: "wide-input#parameter-count",
      settings: { rule: "eslint/max-params" },
    };
    const cases = [
      { name: "explicit", fileName: fileName.value, source: "let value: any;", expectedLines: [1] },
    ];
    const lint = vi
      .fn<RunOxlint>()
      .mockResolvedValueOnce({
        outcome: "ok",
        value: [
          { rule: "typescript/no-explicit-any", index: 0, line: 1, column: 12, spanText: "any" },
        ],
      })
      .mockResolvedValueOnce({ outcome: "ok", value: [] });

    const report = await createOxlintRunner({
      lint,
      configured: vi.fn<typeof runConfiguredOxlint>(),
      readToolchain: vi.fn<typeof readOxlintToolchain>().mockReturnValue({
        outcome: "ok",
        value: "/oxlint",
      }),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      },
    }).conform({ bindings: [explicitAny, maxParams], cases });

    expect(lint).toHaveBeenCalledExactlyOnceWith({
      cli: "/oxlint",
      resolveFrom: expect.not.stringContaining("/hone/explicit-any"),
      sources: cases,
      rules: [
        { kind: "native", id: "typescript/no-explicit-any", options: [] },
        { kind: "native", id: "eslint/max-params", options: [] },
      ],
    });
    expect(report).toEqual({
      outcome: "ok",
      value: [
        { check: "untyped-value#explicit-any", caseName: "explicit", flaggedLines: [1] },
        { check: "wide-input#parameter-count", caseName: "explicit", flaggedLines: [] },
      ],
    });
  });

  it("lints a check that repeats another's rule in its own Oxlint run", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileName = createRepoPath("src/value.ts");
    assert(fileName.outcome === "ok");
    const explicitAny: LintCheckBinding = {
      address: "untyped-value#explicit-any",
      checkOptions: { kind: "piece" },
      ruleSet: TOOL_RULE_SET,
      engine: "oxlint",
      anchor: { kind: "keyword", keyword: "any" },
      pieceRoot: "/hone/explicit-any",
      settings: { rule: "typescript/no-explicit-any" },
      settingValues: {},
      edition: firstEdition.value,
    };
    const repeatedAny: LintCheckBinding = { ...explicitAny, address: "untyped-value#any-again" };
    const cases = [
      { name: "explicit", fileName: fileName.value, source: "let value: any;", expectedLines: [1] },
    ];
    const lint = vi
      .fn<RunOxlint>()
      .mockResolvedValueOnce({
        outcome: "ok",
        value: [
          { rule: "typescript/no-explicit-any", index: 0, line: 1, column: 12, spanText: "any" },
        ],
      })
      .mockResolvedValueOnce({ outcome: "ok", value: [] });

    const report = await createOxlintRunner({
      lint,
      configured: vi.fn<typeof runConfiguredOxlint>(),
      readToolchain: vi.fn<typeof readOxlintToolchain>().mockReturnValue({
        outcome: "ok",
        value: "/oxlint",
      }),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      },
    }).conform({ bindings: [explicitAny, repeatedAny], cases });

    expect(lint).toHaveBeenCalledTimes(2);
    expect(report).toEqual({
      outcome: "ok",
      value: [
        { check: "untyped-value#explicit-any", caseName: "explicit", flaggedLines: [1] },
        { check: "untyped-value#any-again", caseName: "explicit", flaggedLines: [] },
      ],
    });
  });

  it("passes a shared lint rule and its requested edition to Oxlint", async () => {
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const lint = vi.fn<RunOxlint>().mockResolvedValue({ outcome: "ok", value: [] });
    const runner = createOxlintRunner({
      lint,
      configured: vi.fn<typeof runConfiguredOxlint>(),
      readToolchain: vi.fn<typeof readOxlintToolchain>().mockReturnValue({
        outcome: "ok",
        value: "/oxlint",
      }),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      },
    });
    const binding: LintCheckBinding = {
      address: "test-switched-off#skipped-tests",
      checkOptions: { kind: "skipped-tests", coverage: "including-conditional-and-todo" },
      engine: "oxlint",
      ruleSet: TOOL_RULE_SET,
      anchor: { kind: "keyword", keyword: "skip" },
      pieceRoot: "/hone/skipped-tests",
      settings: {
        rule: "skipped-tests",
        pluginNamespace: "hone-test-switched-off-focused-tests",
        module: "oxlint-plugin.ts",
      },
      settingValues: {},
      edition: secondEdition.value,
    };

    const report = await runner.conform({ bindings: [binding], cases: [] });

    expect(report).toEqual({ outcome: "ok", value: [] });
    expect(lint).toHaveBeenCalledWith({
      cli: "/oxlint",
      resolveFrom: expect.not.stringContaining("/hone/skipped-tests"),
      sources: [],
      rules: [
        {
          kind: "plugin",
          id: "hone-test-switched-off-focused-tests/skipped-tests",
          namespace: "hone-test-switched-off-focused-tests",
          module: expect.stringMatching(/skipped-tests[/\\]oxlint-plugin\.ts$/u),
          options: ["conditional-and-todo"],
        },
      ],
    });
  });

  it("reads the toolchain with no peer folder, so typescript-eslint is not required, when a run selects no check that reuses its rules", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath("src/value.ts");
    assert(file.outcome === "ok");
    const config = createRepoPath(".oxlintrc.json");
    assert(config.outcome === "ok");
    const request = {
      ...PLAIN_RUN_REQUEST,
      repoRoot: repoRoot.value,
      trackedPaths: [config.value, file.value],
      uncheckedPaths: [],
      judged: [
        { binding: { ...EXPLICIT_ANY_BINDING, edition: firstEdition.value }, files: [file.value] },
        {
          binding: { ...PARAMETER_COUNT_BINDING, edition: firstEdition.value },
          files: [file.value],
        },
      ],
    };
    const plan = await createProjectionPlan(request);
    assert(plan.outcome === "ok");
    const [projection] = plan.value.entries;
    assert(projection !== undefined);
    const readToolchain = vi
      .fn<typeof readOxlintToolchain>()
      .mockReturnValue({ outcome: "ok", value: "/oxlint" });
    const runner = createOxlintRunner({
      lint: vi.fn<RunOxlint>(),
      configured: vi
        .fn<typeof runConfiguredOxlint>()
        .mockReturnValue({ outcome: "ok", value: INCLUDED_WITH_ONE_SITE }),
      readToolchain,
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: projection.text })
          .mockReturnValueOnce({ outcome: "ok", value: "let value: any;" }),
      },
    });

    await runner.run(request);

    expect(readToolchain).toHaveBeenCalledExactlyOnceWith({
      folder: "/repo",
      peerFolders: [],
      typeNeed: "needs-no-types",
    });
  });

  it("reads the toolchain without the type checker when the typed checks run elsewhere", async () => {
    const file = repoPathSchema.parse("src/value.ts");
    const request = {
      ...PLAIN_RUN_REQUEST,
      repoRoot: absolutePathSchema.parse("C:/repo"),
      trackedPaths: [repoPathSchema.parse(".oxlintrc.json"), file],
      typedChecks: "elsewhere" as const,
      judged: [
        {
          binding: {
            ...EXPLICIT_ANY_BINDING,
            settings: { rule: "typescript/no-floating-promises" },
            edition: FIRST_EDITION,
          },
          files: [file],
        },
      ],
    };
    const plan = await createProjectionPlan(request);
    assert(plan.outcome === "ok");
    const [projection] = plan.value.entries;
    assert(projection !== undefined);
    const readToolchain = vi
      .fn<typeof readOxlintToolchain>()
      .mockReturnValue({ outcome: "ok", value: "/oxlint" });
    const loadTyped = vi.fn<LoadTypedOxlint>().mockResolvedValue({
      outcome: "ok",
      value: () => ({
        outcome: "ok",
        value: { sites: [], unread: [file], withoutTypes: [], looselyTyped: [] },
      }),
    });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: projection.text })
      .mockReturnValueOnce({ outcome: "ok", value: "save();" });

    const report = await createOxlintRunner({
      lint: vi.fn<RunOxlint>(),
      configured: () => ({ outcome: "ok", value: { ...INCLUDED_WITH_ONE_SITE, sites: [] } }),
      readToolchain,
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped,
      fileText: { exists: () => "absent", read },
    }).run(request);

    expect(report).toEqual({ outcome: "ok", value: REPORTED_NOTHING });
    expect(readToolchain).toHaveBeenCalledExactlyOnceWith({
      folder: "C:/repo",
      peerFolders: [],
      typeNeed: "needs-no-types",
    });
    expect(loadTyped).toHaveBeenCalledExactlyOnceWith({
      installRoot: INSTALL_ROOT,
      typeNeed: "needs-no-types",
      typedChecks: "elsewhere",
    });
  });

  it("reports the run's findings when a run selects no check that reuses its rules", async () => {
    const repoRoot = createAbsoluteRoot("C:/repo");
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath("src/value.ts");
    assert(file.outcome === "ok");
    const config = createRepoPath(".oxlintrc.json");
    assert(config.outcome === "ok");
    const request = {
      ...PLAIN_RUN_REQUEST,
      repoRoot: repoRoot.value,
      trackedPaths: [config.value, file.value],
      judged: [
        { binding: { ...EXPLICIT_ANY_BINDING, edition: firstEdition.value }, files: [file.value] },
        {
          binding: { ...PARAMETER_COUNT_BINDING, edition: firstEdition.value },
          files: [file.value],
        },
      ],
    };
    const plan = await createProjectionPlan(request);
    assert(plan.outcome === "ok");
    const [projection] = plan.value.entries;
    assert(projection !== undefined);

    const report = await createOxlintRunner({
      lint: vi.fn<RunOxlint>(),
      configured: () => ({ outcome: "ok", value: INCLUDED_WITH_ONE_SITE }),
      readToolchain: () => ({ outcome: "ok", value: "/oxlint" }),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: projection.text })
          .mockReturnValueOnce({ outcome: "ok", value: "let value: any;" }),
      },
    }).run(request);

    assert(report.outcome === "ok");
    expect(report.value).toEqual({
      ...REPORTED_NOTHING,
      hits: [
        {
          check: "untyped-value#explicit-any",
          file: "src/value.ts",
          anchor: { line: 1, column: 11 },
          snippet: "let value: any;",
        },
      ],
      measured: [
        { check: "untyped-value#explicit-any", file: "src/value.ts" },
        { check: "positional-parameters#parameter-count", file: "src/value.ts" },
      ],
      inapplicable: [],
      nativeExceptions: [],
    });
  });

  it("runs a team's check that needs types beside one that needs none, and names the files without types", async () => {
    const file = repoPathSchema.parse("src/value.ts");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const request = {
      ...PLAIN_RUN_REQUEST,
      repoRoot: absolutePathSchema.parse("C:/repo"),
      trackedPaths: [repoPathSchema.parse(".oxlintrc.json"), file],
      judged: [
        { binding: { ...EXPLICIT_ANY_BINDING, edition: FIRST_EDITION }, files: [file] },
        {
          binding: {
            ...EXPLICIT_ANY_BINDING,
            address: "acme/unhandled-promise#floating-promise" as const,
            ruleSet: { name: acme.value },
            settings: { rule: "typescript/no-floating-promises" },
            edition: FIRST_EDITION,
          },
          files: [file],
        },
      ],
    };
    const plan = await createProjectionPlan(request);
    assert(plan.outcome === "ok");
    const [projection] = plan.value.entries;
    assert(projection !== undefined);
    const withoutTypes = [{ reason: "no-tsconfig", file }] as const;
    const typed = { sites: [], unread: [file], withoutTypes, looselyTyped: [] };
    const loadTyped = vi.fn<LoadTypedOxlint>().mockResolvedValue({
      outcome: "ok",
      value: () => ({ outcome: "ok", value: typed }),
    });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: projection.text })
      .mockReturnValueOnce({ outcome: "ok", value: "let value: any;" });

    const report = await createOxlintRunner({
      lint: vi.fn<RunOxlint>(),
      configured: () => ({ outcome: "ok", value: INCLUDED_WITH_ONE_SITE }),
      readToolchain: () => ({ outcome: "ok", value: "/oxlint" }),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped,
      fileText: { exists: () => "absent", read },
    }).run(request);

    const found = { check: "untyped-value#explicit-any", file };
    const anchor = { line: 1, column: 11 };
    expect(report).toEqual({
      outcome: "ok",
      value: {
        ...REPORTED_NOTHING,
        hits: [{ ...found, anchor, snippet: "let value: any;" }],
        measured: [found],
        withoutTypes,
      },
    });
    expect(loadTyped).toHaveBeenCalledExactlyOnceWith({
      installRoot: INSTALL_ROOT,
      typeNeed: "needs-types",
    });
  });

  it("fails before Oxlint starts when a run selects a check that reuses typescript-eslint and its toolchain is unavailable", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath("src/value.ts");
    assert(file.outcome === "ok");
    const config = createRepoPath(".oxlintrc.json");
    assert(config.outcome === "ok");
    const request = {
      ...PLAIN_RUN_REQUEST,
      repoRoot: repoRoot.value,
      trackedPaths: [config.value, file.value],
      uncheckedPaths: [],
      judged: [
        { binding: { ...NAMING_BINDING, edition: firstEdition.value }, files: [file.value] },
      ],
    };
    const plan = await createProjectionPlan(request);
    assert(plan.outcome === "ok");
    const [projection] = plan.value.entries;
    assert(projection !== undefined);
    const unavailable: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "@typescript-eslint/eslint-plugin",
          peer: "optional",
          supported: "^8.58.0",
          found: { state: "not-installed" },
        },
      ],
    };
    const readToolchain = vi
      .fn<typeof readOxlintToolchain>()
      .mockReturnValue({ outcome: "failed", error: unavailable });
    const configured = vi.fn<typeof runConfiguredOxlint>();
    const runner = createOxlintRunner({
      lint: vi.fn<RunOxlint>(),
      configured,
      readToolchain,
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: projection.text })
          .mockReturnValueOnce({ outcome: "ok", value: "const value = 1;" }),
      },
    });

    const report = await runner.run(request);

    expect(report).toEqual({ outcome: "failed", error: [unavailable] });
  });

  it("reads the toolchain with the naming-convention peer folder and configures nothing when it is unavailable", async () => {
    const file = repoPathSchema.parse("src/value.ts");
    const request = {
      ...PLAIN_RUN_REQUEST,
      repoRoot: absolutePathSchema.parse(REPO_ROOT),
      trackedPaths: [repoPathSchema.parse(".oxlintrc.json"), file],
      judged: [{ binding: { ...NAMING_BINDING, edition: FIRST_EDITION }, files: [file] }],
    };
    const plan = await createProjectionPlan(request);
    assert(plan.outcome === "ok");
    const [projection] = plan.value.entries;
    assert(projection !== undefined);
    const unavailable: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "@typescript-eslint/eslint-plugin",
          peer: "optional",
          supported: "^8.58.0",
          found: { state: "not-installed" },
        },
      ],
    };
    const readToolchain = vi
      .fn<typeof readOxlintToolchain>()
      .mockReturnValue({ outcome: "failed", error: unavailable });
    const configured = vi.fn<typeof runConfiguredOxlint>();
    const runner = createOxlintRunner({
      lint: vi.fn<RunOxlint>(),
      configured,
      readToolchain,
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: projection.text })
          .mockReturnValueOnce({ outcome: "ok", value: "const value = 1;" }),
      },
    });

    await runner.run(request);

    expect({ toolchain: readToolchain.mock.calls, configured: configured.mock.calls }).toEqual({
      toolchain: [
        [{ folder: "/repo", peerFolders: ["/hone/naming-convention"], typeNeed: "needs-no-types" }],
      ],
      configured: [],
    });
  });

  it("requires the generated projection before checking the configured files", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath("src/value.ts");
    assert(file.outcome === "ok");
    const config = createRepoPath(".oxlintrc.json");
    assert(config.outcome === "ok");
    const root = createAbsoluteRoot("/repo");
    assert(root.outcome === "ok");
    const configured = vi.fn<typeof runConfiguredOxlint>();
    const runner = createOxlintRunner({
      lint: vi.fn<RunOxlint>(),
      configured,
      readToolchain: vi.fn<typeof readOxlintToolchain>(),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "unreadable",
            path: "/repo/hone.oxlint.json",
            detail: "Missing projection",
          },
        }),
      },
    });

    const report = await runner.run({
      ...PLAIN_RUN_REQUEST,
      repoRoot: root.value,
      trackedPaths: [config.value, file.value],
      judged: [
        { binding: { ...EXPLICIT_ANY_BINDING, edition: firstEdition.value }, files: [file.value] },
        {
          binding: { ...PARAMETER_COUNT_BINDING, edition: firstEdition.value },
          files: [file.value],
        },
      ],
    });

    expect(configured).not.toHaveBeenCalled();
    expect(report).toEqual({
      outcome: "ok",
      value: {
        projection: "missing",
        projectionFile: "hone.oxlint.json",
        slices: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [],
        measured: [],
        inapplicable: [],
        nativeExceptions: [],
      },
    });
  });

  it("gives the override after the projection as why the root's is not included", async () => {
    const paths = { file: "src/value.ts", config: ".oxlintrc.json" };
    assert(areRepoPaths(paths));
    const { file, config } = paths;
    const root = createAbsoluteRoot("C:/repo");
    assert(root.outcome === "ok");
    const runner = createOxlintRunner({
      lint: vi.fn<RunOxlint>(),
      configured: vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
        outcome: "ok",
        value: {
          state: "not-included",
          overriding: { files: ["src/wide.ts"], rules: ["eslint/max-params"] },
        },
      }),
      readToolchain: vi.fn<typeof readOxlintToolchain>().mockReturnValue({
        outcome: "ok",
        value: "/oxlint",
      }),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: PARAMETER_COUNT_PROJECTION })
          .mockReturnValue({ outcome: "ok", value: "export const value = 1;" }),
      },
    });

    const report = await runner.run({
      ...PLAIN_RUN_REQUEST,
      repoRoot: root.value,
      trackedPaths: [config, file],
      judged: [{ binding: { ...PARAMETER_COUNT_BINDING, edition: FIRST_EDITION }, files: [file] }],
    });

    expect(report).toEqual({
      outcome: "ok",
      value: {
        projection: "not-included",
        projectionFile: "hone.oxlint.json",
        cause: {
          kind: "oxlint-override-after-projection",
          config: ".oxlintrc.json",
          rules: ["eslint/max-params"],
          files: ["src/wide.ts"],
        },
        slices: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [],
        measured: [],
        inapplicable: [],
        nativeExceptions: [],
      },
    });
  });

  it.each([
    {
      expected: {
        projection: "current",
        slices: [
          {
            file: "packages/app/hone.oxlint.json",
            state: "not-included",
            cause: {
              kind: "oxlint-override-after-projection",
              config: "packages/app/.oxlintrc.json",
              rules: ["eslint/max-params"],
              files: ["src/wide.ts"],
            },
          },
        ],
        projectionFile: "hone.oxlint.json",
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [],
        measured: [],
        inapplicable: [],
        nativeExceptions: [],
      },
    },
  ])(
    "gives the override after the projection as why a package slice is not included",
    async ({ expected }) => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const file = createRepoPath("packages/app/src/value.ts");
      assert(file.outcome === "ok");
      const packageConfig = createRepoPath("packages/app/.oxlintrc.json");
      assert(packageConfig.outcome === "ok");
      const rootConfig = createRepoPath(".oxlintrc.json");
      assert(rootConfig.outcome === "ok");
      const root = createAbsoluteRoot("C:/repo");
      assert(root.outcome === "ok");
      const runner = createOxlintRunner({
        lint: vi.fn<RunOxlint>(),
        configured: vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
          outcome: "ok",
          value: {
            state: "not-included",
            overriding: { files: ["src/wide.ts"], rules: ["eslint/max-params"] },
          },
        }),
        readToolchain: () => ({ outcome: "ok", value: "/oxlint" }),
        readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
        loadTyped: LOADS_NOTHING_TYPED,
        fileText: {
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: PARAMETER_COUNT_PROJECTION }),
        },
      });

      const report = await runner.run({
        ...PLAIN_RUN_REQUEST,
        repoRoot: root.value,
        trackedPaths: [rootConfig.value, packageConfig.value, file.value],
        judged: [
          {
            binding: { ...PARAMETER_COUNT_BINDING, edition: firstEdition.value },
            files: [file.value],
          },
        ],
      });

      expect(report).toEqual({ outcome: "ok", value: expected });
    },
  );

  it.each([
    {
      testFiles: {
        suffixes: ["test"],
        folders: ["__tests__"],
        integrationSuffixes: [],
      } satisfies NamedEngineRunRequest["testFiles"],
      configuredResult: {
        state: "included",
        linted: ["src/__tests__/value.ts", "src/value.ts"],
        sites: [
          { rule: "typescript/no-explicit-any", index: 0, line: 1, column: 11, spanText: "any" },
          { rule: "typescript/no-explicit-any", index: 1, line: 1, column: 11, spanText: "any" },
        ],
        disables: [],
      } satisfies ConfiguredOxlintResult,
      expected: {
        projection: "current",
        projectionFile: "hone.oxlint.json",
        slices: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [
          {
            check: "untyped-value#explicit-any",
            file: "src/__tests__/value.ts",
            anchor: { line: 1, column: 11 },
            snippet: "let value: any;",
          },
        ],
        measured: [{ check: "untyped-value#explicit-any", file: "src/__tests__/value.ts" }],
        inapplicable: [{ check: "untyped-value#explicit-any", file: "src/value.ts" }],
        nativeExceptions: [],
      },
    },
  ])(
    "reports a test-scoped check only at the file the run's test folders make a test",
    async ({ testFiles, configuredResult, expected }) => {
      const repoRoot = createAbsoluteRoot("C:/repo");
      assert(repoRoot.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const config = createRepoPath(".oxlintrc.json");
      assert(config.outcome === "ok");
      const test = createRepoPath("src/__tests__/value.ts");
      assert(test.outcome === "ok");
      const production = createRepoPath("src/value.ts");
      assert(production.outcome === "ok");
      const request = {
        ...PLAIN_RUN_REQUEST,
        repoRoot: repoRoot.value,
        testFiles,
        trackedPaths: [config.value, test.value, production.value],
        judged: [
          {
            binding: {
              ...EXPLICIT_ANY_BINDING,
              edition: firstEdition.value,
              scope: "tests" as const,
            },
            files: [test.value, production.value],
          },
        ],
      };
      const plan = await createProjectionPlan(request);
      assert(plan.outcome === "ok");
      const [projection] = plan.value.entries;
      assert(projection !== undefined);

      const report = await createOxlintRunner({
        lint: vi.fn<RunOxlint>(),
        configured: () => ({ outcome: "ok", value: configuredResult }),
        readToolchain: () => ({ outcome: "ok", value: "/oxlint" }),
        readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
        loadTyped: LOADS_NOTHING_TYPED,
        fileText: {
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValueOnce({ outcome: "ok", value: projection.text })
            .mockReturnValueOnce({ outcome: "ok", value: "let value: any;" })
            .mockReturnValueOnce({ outcome: "ok", value: "let value: any;" }),
        },
      }).run(request);

      expect(report).toEqual({ outcome: "ok", value: expected });
    },
  );

  it("passes on the failure to load the type checker when typed checks are left to this run", async () => {
    const file = repoPathSchema.parse("src/value.ts");
    const unloadable: RunnerFailure = {
      kind: "tool-failed",
      detail: { kind: "oxlint-tsconfigs-unread", detail: "TypeScript cannot be loaded" },
    };

    const loadTyped = vi
      .fn<LoadTypedOxlint>()
      .mockResolvedValue({ outcome: "failed", error: unloadable });

    const report = await createOxlintRunner({
      lint: vi.fn<RunOxlint>(),
      configured: vi.fn<typeof runConfiguredOxlint>(),
      readToolchain: () => ({ outcome: "ok", value: "/oxlint" }),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped,
      fileText: { exists: () => "absent", read: vi.fn<FileTextPort["read"]>() },
    }).run({
      ...PLAIN_RUN_REQUEST,
      typedChecks: "this-run",
      repoRoot: absolutePathSchema.parse("C:/repo"),
      trackedPaths: [repoPathSchema.parse(".oxlintrc.json"), file],
      judged: [{ binding: FLOATING_PROMISE_BINDING, files: [file] }],
    });

    expect(report).toEqual({ outcome: "failed", error: [unloadable] });
    expect(loadTyped).toHaveBeenCalledExactlyOnceWith({
      installRoot: PLAIN_RUN_REQUEST.installRoot,
      typeNeed: "needs-types",
      typedChecks: "this-run",
    });
  });

  it("passes on the failure to list Oxlint's type-aware rules, and lints nothing", async () => {
    const unlisted: RunnerFailure = {
      kind: "tool-failed",
      detail: { kind: "oxlint-output-empty", output: "rules" },
    };
    const lint = vi.fn<RunOxlint>();

    const report = await createOxlintRunner({
      lint,
      configured: vi.fn<typeof runConfiguredOxlint>(),
      readToolchain: () => ({ outcome: "ok", value: "/oxlint" }),
      readTypeAwareRules: () => ({ outcome: "failed", error: unlisted }),
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: { exists: () => "absent", read: vi.fn<FileTextPort["read"]>() },
    }).conform({ bindings: [FLOATING_PROMISE_BINDING], cases: [] });

    expect(report).toEqual({ outcome: "failed", error: [unlisted] });
    expect(lint).not.toHaveBeenCalled();
  });

  it("refuses a rule the installed Oxlint does not list as type-aware, naming the piece and the rule", async () => {
    const lint = vi.fn<RunOxlint>();

    const report = await createOxlintRunner({
      lint,
      configured: vi.fn<typeof runConfiguredOxlint>(),
      readToolchain: () => ({ outcome: "ok", value: "/oxlint" }),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: { exists: () => "absent", read: vi.fn<FileTextPort["read"]>() },
    }).conform({
      bindings: [{ ...FLOATING_PROMISE_BINDING, settings: { rule: "eslint/no-console" } }],
      cases: [],
    });

    expect(report).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: "/hone",
          detail: {
            kind: "oxlint-rule-reads-no-types",
            rule: "eslint/no-console",
            untyped: UNTYPED_RULES,
          },
        },
      ],
    });
    expect(lint).not.toHaveBeenCalled();
  });

  it("names the missing type checker when a check that needs types is run on its examples", async () => {
    const unavailable: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "oxlint-tsgolint",
          peer: "optional",
          supported: ">=7.0.2008 <8.0.0",
          found: { state: "not-installed" },
        },
      ],
    };
    const readToolchain = vi
      .fn<typeof readOxlintToolchain>()
      .mockReturnValue({ outcome: "failed", error: unavailable });

    const report = await createOxlintRunner({
      lint: vi.fn<RunOxlint>(),
      configured: vi.fn<typeof runConfiguredOxlint>(),
      readToolchain,
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: { exists: () => "absent", read: vi.fn<FileTextPort["read"]>() },
    }).conform({ bindings: [FLOATING_PROMISE_BINDING], cases: [] });

    expect(report).toEqual({ outcome: "failed", error: [unavailable] });
    expect(readToolchain).toHaveBeenCalledExactlyOnceWith({
      folder: expect.any(String),
      peerFolders: [],
      typeNeed: "needs-types",
    });
  });

  it("asks Oxlint for its type-aware rules only when a check needs types", async () => {
    const readTypeAwareRules = vi.fn<ReadTypeAwareRules>();

    const report = await createOxlintRunner({
      lint: () => Promise.resolve({ outcome: "ok", value: [] }),
      configured: vi.fn<typeof runConfiguredOxlint>(),
      readToolchain: () => ({ outcome: "ok", value: "/oxlint" }),
      readTypeAwareRules,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: { exists: () => "absent", read: vi.fn<FileTextPort["read"]>() },
    }).conform({ bindings: [{ ...EXPLICIT_ANY_BINDING, edition: FIRST_EDITION }], cases: [] });

    expect(report).toEqual({ outcome: "ok", value: [] });
    expect(readTypeAwareRules).not.toHaveBeenCalled();
  });

  it("flags no line for a report the check's rule leaves out", async () => {
    const settings = {
      rule: "typescript/no-floating-promises",
      leavesOut: "asymmetric-matchers",
    } as const;
    const report = { rule: settings.rule, index: 0, column: 1 };

    const verdicts = await createOxlintRunner({
      lint: () =>
        Promise.resolve({
          outcome: "ok",
          value: [
            { ...report, line: 1, spanText: "id: expect.any(String)" },
            { ...report, line: 2, spanText: "id: read()" },
          ],
        }),
      configured: vi.fn<typeof runConfiguredOxlint>(),
      readToolchain: () => ({ outcome: "ok", value: "/oxlint" }),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: { exists: () => "absent", read: vi.fn<FileTextPort["read"]>() },
    }).conform({
      bindings: [{ ...FLOATING_PROMISE_BINDING, settings }],
      cases: [
        {
          name: "a matcher",
          fileName: repoPathSchema.parse("src/a.test.ts"),
          source: "",
          expectedLines: [2],
        },
      ],
    });

    expect(verdicts).toEqual({
      outcome: "ok",
      value: [
        { check: FLOATING_PROMISE_BINDING.address, caseName: "a matcher", flaggedLines: [2] },
      ],
    });
  });

  it("fails as the tool, naming the config, when an Oxlint config that governs a file is not tracked", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const file = createRepoPath("src/value.ts");
    assert(file.outcome === "ok");
    const configured = vi.fn<typeof runConfiguredOxlint>();
    const runner = createOxlintRunner({
      lint: vi.fn<RunOxlint>(),
      configured,
      readToolchain: vi.fn<typeof readOxlintToolchain>(),
      readTypeAwareRules: LISTS_TYPE_AWARE_RULES,
      loadTyped: LOADS_NOTHING_TYPED,
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("absent")
          .mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>(),
      },
    });

    const report = await runner.run({
      ...PLAIN_RUN_REQUEST,
      repoRoot: repoRoot.value,
      trackedPaths: [file.value],
      judged: [
        { binding: { ...EXPLICIT_ANY_BINDING, edition: FIRST_EDITION }, files: [file.value] },
      ],
    });

    expect(report).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "tool-failed",
          detail: {
            kind: "oxlint-config-not-tracked",
            file: expect.stringMatching(/\.oxlintrc\.jsonc$/u),
          },
        },
      ],
    });
    expect(configured).not.toHaveBeenCalled();
  });
});
