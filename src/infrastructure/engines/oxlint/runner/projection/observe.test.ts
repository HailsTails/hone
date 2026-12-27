import { assert, describe, expect, it, vi } from "vitest";

import type {
  FileReadResult,
  FileTextPort,
} from "../../../../../application/ports/file-system/file-text-port.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { createTeamRuleSet } from "../../../../../domain/rule-set/rule-set-facts.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import { bindCheck } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { editionSchema, FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import type { runConfiguredOxlint } from "../toolchain/configured-oxlint.ts";
import {
  NOTHING_TYPED,
  type RunTypedOxlint,
  type TypedObservation,
} from "../toolchain/typed-oxlint.ts";
import { observeProjection } from "./observe.ts";

const PARAMETER_COUNT = "positional-parameters#parameter-count";

const PARAMETER_COUNT_CHECK = {
  ruleSet: TOOL_IDENTITY.ownRuleSet,
  engine: "oxlint",
  address: PARAMETER_COUNT,
  anchor: { kind: "keyword", keyword: "function" },
  pieceRoot: "/installed/parameter-count",
  settings: { rule: "eslint/max-params" },
  settingValues: {},
  edition: FIRST_EDITION,
} satisfies Parameters<typeof bindCheck>[0];

const MAX_PARAMS = { kind: "native", id: "eslint/max-params", options: [] } as const;

const FLOATING_PROMISE = "acme/unhandled-promise#floating-promise";

const FLOATING_PROMISE_CHECK = {
  ...PARAMETER_COUNT_CHECK,
  address: FLOATING_PROMISE,
  pieceRoot: "/repo/acme/floating-promise",
  settings: { rule: "typescript/no-floating-promises" },
} satisfies Parameters<typeof bindCheck>[0];

const NO_FLOATING_PROMISES = {
  kind: "typed",
  id: "typescript/no-floating-promises",
  options: [],
} as const;

const NO_UNNECESSARY_CONDITION = {
  kind: "typed",
  id: "typescript/no-unnecessary-condition",
  options: [],
} as const;

const GENERATED_CLIENT = {
  files: ["src/gen/**"],
  outsideParty: "a code generator",
};

const runTypedWithLoose =
  (loose: TypedObservation["looselyTyped"][number]): RunTypedOxlint =>
  () => ({
    outcome: "ok",
    value: { sites: [], unread: [], withoutTypes: [], looselyTyped: [loose] },
  });

const PROJECTION = repoPathSchema.parse("hone.oxlint.json");

const PACKAGE_PROJECTION = repoPathSchema.parse("packages/app/hone.oxlint.json");

const CONFIG = repoPathSchema.parse(".oxlintrc.json");

const VALUE = repoPathSchema.parse("src/value.ts");

const VALUE_TEST = repoPathSchema.parse("src/value.test.ts");

const PACKAGE_VALUE = repoPathSchema.parse("packages/app/src/value.ts");

const ROOT_SCOPE = {
  directory: undefined,
  file: PROJECTION,
  config: CONFIG,
  generated: { kind: "write", file: PROJECTION, text: "{}\n" },
} as const;

const PACKAGE_SCOPE = {
  directory: repoPathSchema.parse("packages/app"),
  file: PACKAGE_PROJECTION,
  config: repoPathSchema.parse("packages/app/.oxlintrc.json"),
  generated: { kind: "write", file: PACKAGE_PROJECTION, text: "{}\n" },
} as const;

const PROJECTION_READ: FileReadResult = { outcome: "ok", value: "{}\n" };

const REQUEST = {
  repoRoot: absolutePathSchema.parse("C:/repo"),
  testFiles: DEFAULT_TEST_FILES,
  generated: [],
  runTyped: () => NOTHING_TYPED,
  fileText: { read: () => PROJECTION_READ, exists: () => "absent" },
  resolveCli: () => ({ outcome: "ok", value: "/oxlint" }),
  disableConfiguration: "/install/disable-inspection.json",
} satisfies Omit<Parameters<typeof observeProjection>[0], "scope" | "rules" | "configured">;

const NOTHING_FOUND = {
  hits: [],
  measured: [],
  inapplicable: [],
  withoutTypes: [],
  nativeExceptions: [],
};

describe("observeProjection", () => {
  it("takes a projection a formatter has laid out differently as current", () => {
    const observation = observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [] },
      rules: [],
      fileText: { exists: () => "present", read: () => ({ outcome: "ok", value: "{\r\n}" }) },
      configured: vi.fn<typeof runConfiguredOxlint>(),
    });

    expect(observation).toStrictEqual({
      outcome: "ok",
      value: { ...NOTHING_FOUND, state: "current", file: PROJECTION },
    });
  });

  it("refuses a stale package projection even when the package has no checked files", () => {
    const configured = vi.fn<typeof runConfiguredOxlint>();

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...PACKAGE_SCOPE, files: [] },
      rules: [],
      fileText: {
        exists: () => "present",
        read: () => ({ outcome: "ok", value: '{ "rules": {} }' }),
      },
      configured,
    });

    expect(observation).toStrictEqual({
      outcome: "ok",
      value: { ...NOTHING_FOUND, state: "out-of-date", file: PACKAGE_PROJECTION },
    });
    expect(configured).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "the override that comes after the projection, with the scope's config",
      overriding: { files: ["src/wide.ts"], rules: ["max-params"] },
      cause: {
        kind: "oxlint-override-after-projection",
        config: "packages/app/.oxlintrc.json",
        rules: ["max-params"],
        files: ["src/wide.ts"],
      },
    },
    {
      name: "that nothing extends the projection when no override follows it",
      overriding: undefined,
      cause: { kind: "oxlint-projection-not-extended" },
    },
  ])("gives $name as why the scope is not included", ({ overriding, cause }) => {
    const path = createDefaultPathPort({});
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce(PROJECTION_READ)
      .mockReturnValueOnce({ outcome: "ok", value: "export const value = 1;" });

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...PACKAGE_SCOPE, files: [PACKAGE_VALUE] },
      rules: [{ binding: bindCheck(PARAMETER_COUNT_CHECK), rule: MAX_PARAMS }],
      fileText: { read, exists: () => "present" },
      configured: () => ({
        outcome: "ok",
        value: { state: "not-included", overriding },
      }),
    });

    expect(observation).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        state: "not-included",
        file: PACKAGE_PROJECTION,
        cause,
      },
    });
    expect(read.mock.calls).toEqual([
      [{ path: path.join({ segments: [REQUEST.repoRoot, PACKAGE_PROJECTION] }) }],
      [{ path: path.join({ segments: [REQUEST.repoRoot, PACKAGE_VALUE] }) }],
    ]);
  });

  it("names the right file for a finding when one folder has its own options", () => {
    const paths = { ui: "src/ui", button: "src/ui/button.ts" };
    assert(areRepoPaths(paths));
    const site = { rule: "eslint/max-params", line: 1, column: 0, spanText: "wide", index: 0 };
    const included = { state: "included", sites: [], disables: [] } as const;
    const configured = vi
      .fn<typeof runConfiguredOxlint>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: { ...included, linted: [VALUE, VALUE_TEST] },
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: { ...included, linted: [paths.button], sites: [site] },
      });

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [VALUE, paths.button, VALUE_TEST] },
      rules: [
        {
          binding: bindCheck(PARAMETER_COUNT_CHECK),
          rule: { ...MAX_PARAMS, folderOptions: [{ folder: paths.ui, options: [{ max: 5 }] }] },
        },
      ],
      configured,
    });

    assert(observation.outcome === "ok");
    const { hits, measured } = observation.value;
    expect(hits).toEqual([
      {
        check: PARAMETER_COUNT,
        file: "src/ui/button.ts",
        anchor: { line: 1, column: 0 },
        snippet: "{}",
      },
    ]);
    expect(measured).toEqual([
      { file: "src/value.ts", check: PARAMETER_COUNT },
      { file: "src/value.test.ts", check: PARAMETER_COUNT },
      { file: "src/ui/button.ts", check: PARAMETER_COUNT },
    ]);
  });

  it("withholds measurement and lists a native exception for a check in a package's native suppressions", () => {
    const path = createDefaultPathPort({});
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce(PROJECTION_READ)
      .mockReturnValueOnce({ outcome: "ok", value: "export const value = 1;" })
      .mockReturnValueOnce({
        outcome: "ok",
        value: '{"src/value.ts":{"max-params":{"count":1}}}',
      });

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...PACKAGE_SCOPE, files: [PACKAGE_VALUE] },
      rules: [{ binding: bindCheck(PARAMETER_COUNT_CHECK), rule: MAX_PARAMS }],
      fileText: { read, exists: () => "present" },
      configured: () => ({
        outcome: "ok",
        value: { state: "included", linted: ["src/value.ts"], sites: [], disables: [] },
      }),
    });

    expect(observation).toStrictEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        state: "current",
        file: PACKAGE_PROJECTION,
        nativeExceptions: [
          {
            kind: "suppression-entry",
            file: PACKAGE_VALUE,
            check: PARAMETER_COUNT,
            location: "packages/app/oxlint-suppressions.json",
          },
        ],
      },
    });
    expect(read.mock.calls).toEqual([
      [{ path: path.join({ segments: [REQUEST.repoRoot, PACKAGE_PROJECTION] }) }],
      [{ path: path.join({ segments: [REQUEST.repoRoot, PACKAGE_VALUE] }) }],
      [
        {
          path: path.join({
            segments: [REQUEST.repoRoot, "packages/app/oxlint-suppressions.json"],
          }),
        },
      ],
    ]);
  });

  it.each([
    {
      reported: "a disable",
      disables: [{ fileName: "src/other.ts", line: 1, text: "eslint-disable" }],
      sites: [],
      detail: { kind: "oxlint-disable-unrequested", files: ["src/other.ts"] },
    },
    {
      reported: "a finding",
      disables: [],
      sites: [{ rule: "eslint/max-params", index: 1, line: 1, column: 1, spanText: "{}" }],
      detail: { kind: "oxlint-finding-unrequested" },
    },
  ])(
    "fails as the tool's failure when Oxlint reports $reported in a file it was not asked to lint",
    ({ disables, sites, detail }) => {
      const observation = observeProjection({
        ...REQUEST,
        scope: { ...ROOT_SCOPE, files: [VALUE] },
        rules: [],
        configured: () => ({
          outcome: "ok",
          value: { state: "included", linted: ["src/value.ts"], sites, disables },
        }),
      });

      expect(observation).toEqual({
        outcome: "failed",
        error: {
          kind: "tool-failed",
          detail,
        },
      });
    },
  );

  it("hits and measures a test-scoped check only at test files", () => {
    const binding = bindCheck({ ...PARAMETER_COUNT_CHECK, scope: "tests" });
    const site = { rule: "eslint/max-params", line: 1, column: 1, spanText: "{}" };

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [VALUE, VALUE_TEST] },
      rules: [{ binding, rule: MAX_PARAMS }],
      configured: () => ({
        outcome: "ok",
        value: {
          state: "included",
          linted: ["src/value.ts", "src/value.test.ts"],
          sites: [
            { ...site, index: 0 },
            { ...site, index: 1 },
          ],
          disables: [],
        },
      }),
    });

    expect(observation).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        state: "current",
        file: PROJECTION,
        hits: [
          {
            check: PARAMETER_COUNT,
            file: VALUE_TEST,
            anchor: { line: 1, column: 1 },
            snippet: "{}",
          },
        ],
        measured: [{ file: VALUE_TEST, check: PARAMETER_COUNT }],
        inapplicable: [{ file: VALUE, check: PARAMETER_COUNT }],
      },
    });
  });

  it("lists an unlinted file as ignored by a test-scoped check only at test files", () => {
    const binding = bindCheck({ ...PARAMETER_COUNT_CHECK, scope: "tests" });

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [VALUE, VALUE_TEST] },
      rules: [{ binding, rule: MAX_PARAMS }],
      configured: () => ({
        outcome: "ok",
        value: { state: "included", linted: [], sites: [], disables: [] },
      }),
    });

    expect(observation).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        state: "current",
        file: PROJECTION,
        inapplicable: [{ file: VALUE, check: PARAMETER_COUNT }],
        nativeExceptions: [{ kind: "ignore", file: VALUE_TEST, check: PARAMETER_COUNT }],
      },
    });
  });

  it.each([
    {
      at: "a production file",
      file: VALUE,
      measured: [],
      inapplicable: [{ file: VALUE, check: PARAMETER_COUNT }],
      nativeExceptions: [],
    },
    {
      at: "a test file",
      file: VALUE_TEST,
      measured: [{ file: VALUE_TEST, check: PARAMETER_COUNT }],
      inapplicable: [],
      nativeExceptions: [
        {
          kind: "inline-disable",
          file: VALUE_TEST,
          line: 1,
          text: "// oxlint-disable-next-line max-params",
          check: PARAMETER_COUNT,
          reach: "one-check",
          extent: "lines",
        },
      ],
    },
  ])(
    "reads a disable comment as a test-scoped check's exception only at test files, at $at",
    ({ file, measured, inapplicable, nativeExceptions }) => {
      const binding = bindCheck({ ...PARAMETER_COUNT_CHECK, scope: "tests" });
      const text = "// oxlint-disable-next-line max-params";

      const observation = observeProjection({
        ...REQUEST,
        scope: { ...ROOT_SCOPE, files: [file] },
        rules: [{ binding, rule: MAX_PARAMS }],
        configured: () => ({
          outcome: "ok",
          value: {
            state: "included",
            linted: [file],
            sites: [],
            disables: [{ fileName: file, line: 1, text }],
          },
        }),
      });

      expect(observation).toStrictEqual({
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          state: "current",
          file: PROJECTION,
          measured,
          inapplicable,
          nativeExceptions,
        },
      });
    },
  );

  it.each([
    { edition: "1", specifics: {} },
    { edition: "2", specifics: { specifics: { "flagged-name": "item_count" } } },
  ])(
    "reports a hit with its own line's text, and a flagged name from its edition, at edition $edition",
    ({ edition, specifics }) => {
      const binding = bindCheck({
        ...PARAMETER_COUNT_CHECK,
        edition: editionSchema.parse(edition),
        findingSpecificsFrom: { "flagged-name": editionSchema.parse("2") },
      });
      const site = { rule: "eslint/max-params", index: 0, line: 2, column: 3 };
      const text = '{\n  "rules": {}\n}\n';

      const observation = observeProjection({
        ...REQUEST,
        scope: {
          ...ROOT_SCOPE,
          files: [VALUE],
          generated: { kind: "write", file: PROJECTION, text },
        },
        fileText: { read: () => ({ outcome: "ok", value: text }), exists: () => "absent" },
        rules: [{ binding, rule: MAX_PARAMS }],
        configured: () => ({
          outcome: "ok",
          value: {
            state: "included",
            linted: ["src/value.ts"],
            sites: [{ ...site, spanText: "item_count: number" }],
            disables: [],
          },
        }),
      });

      const anchor = { line: 2, column: 3 };
      const snippet = '"rules": {}';
      expect(observation).toStrictEqual({
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          state: "current",
          file: PROJECTION,
          hits: [{ check: PARAMETER_COUNT, file: VALUE, anchor, snippet, ...specifics }],
          measured: [{ file: VALUE, check: PARAMETER_COUNT }],
        },
      });
    },
  );

  it("judges a check that needs types only on the linted files whose types were read", () => {
    const loose = repoPathSchema.parse("src/loose.ts");
    const ignored = repoPathSchema.parse("src/ignored.ts");
    const site = { rule: NO_FLOATING_PROMISES.id, line: 1, column: 1, spanText: "{}" };

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [VALUE, loose, ignored] },
      rules: [{ binding: bindCheck(FLOATING_PROMISE_CHECK), rule: NO_FLOATING_PROMISES }],
      runTyped: () => ({
        outcome: "ok",
        value: {
          sites: [{ ...site, file: VALUE }],
          unread: [loose],
          withoutTypes: [{ reason: "no-tsconfig", file: loose }],
          looselyTyped: [],
        },
      }),
      configured: () => ({
        outcome: "ok",
        value: { state: "included", linted: [VALUE, loose], sites: [], disables: [] },
      }),
    });

    const anchor = { line: 1, column: 1 };
    expect(observation).toStrictEqual({
      outcome: "ok",
      value: {
        state: "current",
        file: PROJECTION,
        hits: [{ check: FLOATING_PROMISE, file: VALUE, anchor, snippet: "{}" }],
        measured: [{ file: VALUE, check: FLOATING_PROMISE }],
        inapplicable: [],
        withoutTypes: [{ reason: "no-tsconfig", file: loose }],
        nativeExceptions: [{ kind: "ignore", file: ignored, check: FLOATING_PROMISE }],
      },
    });
  });

  it("measures a check that needs no types on a file whose types were not read", () => {
    const observation = observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [VALUE] },
      rules: [
        { binding: bindCheck(PARAMETER_COUNT_CHECK), rule: MAX_PARAMS },
        { binding: bindCheck(FLOATING_PROMISE_CHECK), rule: NO_FLOATING_PROMISES },
      ],
      runTyped: () => ({
        outcome: "ok",
        value: {
          sites: [],
          unread: [VALUE],
          withoutTypes: [{ reason: "no-tsconfig", file: VALUE }],
          looselyTyped: [],
        },
      }),
      configured: () => ({
        outcome: "ok",
        value: { state: "included", linted: [VALUE], sites: [], disables: [] },
      }),
    });

    expect(observation).toStrictEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        state: "current",
        file: PROJECTION,
        measured: [{ file: VALUE, check: PARAMETER_COUNT }],
        withoutTypes: [{ reason: "no-tsconfig", file: VALUE }],
      },
    });
  });

  it("names a team's check for the files whose tsconfig leaves off an option it needs, and measures the rest", () => {
    const strict = repoPathSchema.parse("strict/value.ts");
    const tsconfig = repoPathSchema.parse("src/tsconfig.json");
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const condition = bindCheck({
      ...FLOATING_PROMISE_CHECK,
      ruleSet: acme,
      address: "condition#one-way",
      settings: { rule: NO_UNNECESSARY_CONDITION.id },
    });

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [VALUE, strict] },
      rules: [{ binding: condition, rule: NO_UNNECESSARY_CONDITION }],
      runTyped: runTypedWithLoose({
        rule: NO_UNNECESSARY_CONDITION.id,
        tsconfig,
        options: ["noUncheckedIndexedAccess"],
        files: [VALUE],
      }),
      configured: () => ({
        outcome: "ok",
        value: { state: "included", linted: [VALUE, strict], sites: [], disables: [] },
      }),
    });

    expect(observation).toStrictEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        state: "current",
        file: PROJECTION,
        measured: [{ file: strict, check: condition.address }],
        withoutTypes: [
          {
            reason: "options-off",
            check: condition.address,
            tsconfig,
            options: ["noUncheckedIndexedAccess"],
            files: 1,
          },
        ],
      },
    });
  });

  it("counts for a loose tsconfig only the files the check judges", () => {
    const client = repoPathSchema.parse("src/gen/client.ts");
    const tsconfig = repoPathSchema.parse("src/tsconfig.json");
    const binding = bindCheck({
      ...FLOATING_PROMISE_CHECK,
      settings: { rule: NO_UNNECESSARY_CONDITION.id },
      conventions: ["generated"],
      scope: "production",
    });

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [VALUE, VALUE_TEST, client] },
      generated: [GENERATED_CLIENT],
      rules: [{ binding, rule: NO_UNNECESSARY_CONDITION }],
      runTyped: runTypedWithLoose({
        rule: NO_UNNECESSARY_CONDITION.id,
        tsconfig,
        options: ["strictNullChecks"],
        files: [VALUE, VALUE_TEST, client],
      }),
      configured: () => ({
        outcome: "ok",
        value: { state: "included", linted: [VALUE, VALUE_TEST, client], sites: [], disables: [] },
      }),
    });

    expect(observation).toStrictEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        state: "current",
        file: PROJECTION,
        inapplicable: [
          { file: client, check: FLOATING_PROMISE },
          { file: VALUE_TEST, check: FLOATING_PROMISE },
        ],
        withoutTypes: [
          {
            reason: "options-off",
            check: FLOATING_PROMISE,
            tsconfig,
            options: ["strictNullChecks"],
            files: 1,
          },
        ],
      },
    });
  });

  it("names no tsconfig whose only files are generated, which the check doesn't judge", () => {
    const client = repoPathSchema.parse("src/gen/client.ts");
    const binding = bindCheck({
      ...FLOATING_PROMISE_CHECK,
      settings: { rule: NO_UNNECESSARY_CONDITION.id },
      conventions: ["generated"],
    });

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [client] },
      generated: [GENERATED_CLIENT],
      rules: [{ binding, rule: NO_UNNECESSARY_CONDITION }],
      runTyped: runTypedWithLoose({
        rule: NO_UNNECESSARY_CONDITION.id,
        tsconfig: repoPathSchema.parse("src/gen/tsconfig.json"),
        options: ["strictNullChecks"],
        files: [client],
      }),
      configured: () => ({
        outcome: "ok",
        value: { state: "included", linted: [client], sites: [], disables: [] },
      }),
    });

    expect(observation).toStrictEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        state: "current",
        file: PROJECTION,
        inapplicable: [{ file: client, check: FLOATING_PROMISE }],
      },
    });
  });

  it("checks that the team's configuration includes the strict typed rule alongside native rules", () => {
    const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
      outcome: "ok",
      value: { state: "included", linted: [VALUE], sites: [], disables: [] },
    });

    observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [VALUE] },
      rules: [
        {
          binding: bindCheck({
            ...FLOATING_PROMISE_CHECK,
            settings: { rule: "typescript/no-unnecessary-condition" },
          }),
          rule: { kind: "typed", id: "typescript/no-unnecessary-condition", options: [] },
        },
        { binding: bindCheck(PARAMETER_COUNT_CHECK), rule: MAX_PARAMS },
      ],
      configured,
    });

    expect(configured).toHaveBeenCalledExactlyOnceWith({
      cli: "/oxlint",
      disableConfiguration: REQUEST.disableConfiguration,
      folder: REQUEST.repoRoot,
      sources: [{ file: VALUE, fileName: "src/value.ts", source: "{}\n" }],
      repoRoot: REQUEST.repoRoot,
      config: ".oxlintrc.json",
      projection: "hone.oxlint.json",
      rules: [NO_UNNECESSARY_CONDITION, MAX_PARAMS],
    });
  });

  it.each([
    { name: "the repository root", scope: { ...ROOT_SCOPE, files: [VALUE] }, inRepository: "" },
    {
      name: "a package",
      scope: { ...PACKAGE_SCOPE, files: [PACKAGE_VALUE] },
      inRepository: "packages/app",
    },
  ])("runs Oxlint in the folder of $name", ({ scope, inRepository }) => {
    const path = createDefaultPathPort({});
    const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
      outcome: "ok",
      value: { state: "included", linted: ["src/value.ts"], sites: [], disables: [] },
    });
    observeProjection({
      ...REQUEST,
      scope,
      rules: [{ binding: bindCheck(PARAMETER_COUNT_CHECK), rule: MAX_PARAMS }],
      configured,
    });
    const [invocation] = configured.mock.calls;
    assert.isDefined(invocation);
    const [{ folder }] = invocation;

    const location = path.relative({ from: REQUEST.repoRoot, to: folder });

    expect(location).toEqual({ relation: "within-root", path: inRepository });
  });

  it("asks for types only for linted files outside declared generated code, where the check is inapplicable", () => {
    const client = repoPathSchema.parse("src/gen/client.ts");
    const ignored = repoPathSchema.parse("src/ignored.ts");
    const binding = bindCheck({ ...FLOATING_PROMISE_CHECK, conventions: ["generated"] });
    const runTyped = vi.fn<RunTypedOxlint>().mockReturnValue(NOTHING_TYPED);

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [VALUE, client, ignored] },
      generated: [{ files: ["src/gen/**"], outsideParty: "a code generator" }],
      rules: [{ binding, rule: NO_FLOATING_PROMISES }],
      runTyped,
      configured: () => ({
        outcome: "ok",
        value: { state: "included", linted: [VALUE, client], sites: [], disables: [] },
      }),
    });

    expect(observation).toStrictEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        state: "current",
        file: PROJECTION,
        measured: [{ file: VALUE, check: FLOATING_PROMISE }],
        inapplicable: [{ file: client, check: FLOATING_PROMISE }],
        nativeExceptions: [{ kind: "ignore", file: ignored, check: FLOATING_PROMISE }],
      },
    });
    expect(runTyped).toHaveBeenCalledExactlyOnceWith({
      cli: "/oxlint",
      folder: expect.any(String),
      repoRoot: REQUEST.repoRoot,
      rules: [NO_FLOATING_PROMISES],
      sources: [{ file: VALUE, fileName: "src/value.ts", source: "{}\n" }],
    });
  });

  it("asks for types only for files a check that needs types reaches", () => {
    const runTyped = vi.fn<RunTypedOxlint>().mockReturnValue(NOTHING_TYPED);
    const binding = bindCheck({ ...FLOATING_PROMISE_CHECK, scope: "production" });

    observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [VALUE, VALUE_TEST] },
      rules: [
        { binding, rule: NO_FLOATING_PROMISES },
        { binding: bindCheck(PARAMETER_COUNT_CHECK), rule: MAX_PARAMS },
      ],
      runTyped,
      configured: () => ({
        outcome: "ok",
        value: { state: "included", linted: [VALUE, VALUE_TEST], sites: [], disables: [] },
      }),
    });

    expect(runTyped).toHaveBeenCalledExactlyOnceWith({
      cli: "/oxlint",
      folder: expect.any(String),
      repoRoot: REQUEST.repoRoot,
      rules: [NO_FLOATING_PROMISES],
      sources: [{ file: VALUE, fileName: "src/value.ts", source: "{}\n" }],
    });
  });

  it("passes on the failure of a typed run", () => {
    const failed = {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "oxlint-typed-rules-unmeasured" },
      },
    } as const;

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [VALUE] },
      rules: [{ binding: bindCheck(FLOATING_PROMISE_CHECK), rule: NO_FLOATING_PROMISES }],
      runTyped: () => failed,
      configured: () => ({
        outcome: "ok",
        value: { state: "included", linted: [VALUE], sites: [], disables: [] },
      }),
    });

    expect(observation).toEqual(failed);
  });

  it("leaves out the reports its rule leaves out, and still measures the file", () => {
    const rule = { ...NO_FLOATING_PROMISES, leavesOut: "asymmetric-matchers" } as const;
    const site = { rule: rule.id, file: VALUE_TEST, line: 1, column: 1 };

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [VALUE_TEST] },
      rules: [{ binding: bindCheck(FLOATING_PROMISE_CHECK), rule }],
      runTyped: () => ({
        outcome: "ok",
        value: {
          sites: [{ ...site, spanText: "id: expect.any(String)" }],
          unread: [],
          withoutTypes: [],
          looselyTyped: [],
        },
      }),
      configured: () => ({
        outcome: "ok",
        value: { state: "included", linted: [VALUE_TEST], sites: [], disables: [] },
      }),
    });

    expect(observation).toStrictEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        state: "current",
        file: PROJECTION,
        measured: [{ file: VALUE_TEST, check: FLOATING_PROMISE }],
      },
    });
  });

  it("says which source could not be read, and lints nothing", () => {
    const configured = vi.fn<typeof runConfiguredOxlint>();
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce(PROJECTION_READ)
      .mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "C:/repo/src/value.ts", detail: "EACCES" },
      });

    const observation = observeProjection({
      ...REQUEST,
      scope: { ...ROOT_SCOPE, files: [VALUE] },
      rules: [],
      fileText: { ...REQUEST.fileText, read },
      configured,
    });

    expect(observation).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: "src/value.ts", detail: "EACCES" },
    });
    expect(configured).not.toHaveBeenCalled();
  });

  it("runs Oxlint in a package scope's own folder, and at the repository root for the root scope", () => {
    const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
      outcome: "ok",
      value: { state: "not-included", overriding: undefined },
    });
    const request = { ...REQUEST, rules: [], configured };

    observeProjection({ ...request, scope: { ...PACKAGE_SCOPE, files: [PACKAGE_VALUE] } });
    observeProjection({ ...request, scope: { ...ROOT_SCOPE, files: [VALUE] } });
    const [packageCall, rootCall, ...otherCalls] = configured.mock.calls;

    assert.isDefined(packageCall);
    assert.isDefined(rootCall);
    expect(packageCall[0].folder).toBe("C:/repo/packages/app");
    expect(rootCall[0].folder).toBe("C:/repo");
    expect(otherCalls).toEqual([]);
  });
});
