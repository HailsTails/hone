import { afterEach, assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import * as temporaryDirectory from "../../../../node/file-system/temporary-directory-port.ts";
import { createSlashedPath } from "../../../protocol/toolchain/slashed-path.ts";
import type { ReadTsconfig, Tsconfig } from "../../../protocol/toolchain/typescript-compiler.ts";
import type { TypedOxlintRule } from "../selected-rule.ts";
import * as batches from "./oxlint-batches.ts";
import * as command from "./oxlint-command.ts";
import { createRunTypedOxlint } from "./typed-oxlint.ts";

afterEach(() => vi.restoreAllMocks());

const REPO_ROOT = absolutePathSchema.parse(import.meta.dirname);

const SLASHED_ROOT = createSlashedPath([REPO_ROOT]);

const FLOATING: TypedOxlintRule = {
  kind: "typed",
  id: "typescript/no-floating-promises",
  options: [],
};

const COVERS_EVERY_FILE: ReadTsconfig = () => ({
  files: new Set([
    `${SLASHED_ROOT}/api/a.ts`,
    `${SLASHED_ROOT}/web/a.ts`,
    `${SLASHED_ROOT}/web/b.ts`,
  ]),
  references: [],
  optionsOff: [],
});

describe("createRunTypedOxlint", () => {
  it("gives each finding's file, rule and place", () => {
    const folder = absolutePathSchema.parse(`${REPO_ROOT}/web`);
    const file = createRepoPath("web/a.ts");
    assert(file.outcome === "ok");
    const run = vi.spyOn(command, "runTypedOxlintProcess").mockReturnValue({
      outcome: "ok",
      value:
        '{"diagnostics":[{"filename":"a.ts","code":"typescript(no-floating-promises)","message":"Unhandled","labels":[{"span":{"offset":1,"line":2,"length":7}}]}],"number_of_files":1,"number_of_rules":1}',
    });
    const runTyped = createRunTypedOxlint({ readTsconfig: COVERS_EVERY_FILE });

    const observed = runTyped({
      cli: "/oxlint",
      folder,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [{ file: file.value, fileName: "a.ts", source: "\nstart();" }],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        sites: [
          {
            file: file.value,
            rule: "typescript/no-floating-promises",
            line: 2,
            column: 1,
            spanText: "start()",
          },
        ],
        unread: [],
        withoutTypes: [],
        looselyTyped: [],
      },
    });
    expect(run).toHaveBeenCalledExactlyOnceWith({
      cli: "/oxlint",
      folder,
      arguments: expect.arrayContaining(["--type-aware", "--no-ignore", "a.ts"]),
    });
  });

  it("places a finding in a file with a byte order mark, which the type checker doesn't count", () => {
    const file = createRepoPath("web/a.ts");
    assert(file.outcome === "ok");
    vi.spyOn(command, "runTypedOxlintProcess").mockReturnValue({
      outcome: "ok",
      value:
        '{"diagnostics":[{"filename":"web/a.ts","code":"typescript(no-floating-promises)","message":"Unhandled","labels":[{"span":{"offset":0,"line":1,"length":7}}]}],"number_of_files":1,"number_of_rules":1}',
    });
    const runTyped = createRunTypedOxlint({ readTsconfig: COVERS_EVERY_FILE });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [{ file: file.value, fileName: "web/a.ts", source: "\uFEFFstart();" }],
    });

    const place = { line: 1, column: 1, spanText: "start()" };
    expect(observed).toEqual({
      outcome: "ok",
      value: {
        sites: [{ file: file.value, rule: FLOATING.id, ...place }],
        unread: [],
        withoutTypes: [],
        looselyTyped: [],
      },
    });
  });

  it("runs every batch and joins what each one found", () => {
    const paths = everyOk({
      entries: ["web/a.ts", "web/b.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [first, second] = paths.value;
    vi.spyOn(batches, "createBatchBudget").mockReturnValue({
      initialCost: 0,
      limit: 1,
      measureOperand: () => 1,
    });
    vi.spyOn(command, "runTypedOxlintProcess")
      .mockReturnValueOnce({
        outcome: "ok",
        value:
          '{"diagnostics":[{"filename":"web/a.ts","code":"typescript(no-floating-promises)","message":"Unhandled","labels":[{"span":{"offset":0,"line":1,"length":3}}]}],"number_of_files":1,"number_of_rules":1}',
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value:
          '{"diagnostics":[{"filename":"web/b.ts","code":"typescript(no-floating-promises)","message":"Unhandled","labels":[{"span":{"offset":0,"line":1,"length":3}}]}],"number_of_files":1,"number_of_rules":1}',
      });
    const runTyped = createRunTypedOxlint({ readTsconfig: COVERS_EVERY_FILE });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [
        { file: first, fileName: "web/a.ts", source: "a()" },
        { file: second, fileName: "web/b.ts", source: "b()" },
      ],
    });

    const place = { rule: FLOATING.id, line: 1, column: 1 };
    expect(observed).toEqual({
      outcome: "ok",
      value: {
        sites: [
          { ...place, file: first, spanText: "a()" },
          { ...place, file: second, spanText: "b()" },
        ],
        unread: [],
        withoutTypes: [],
        looselyTyped: [],
      },
    });
  });

  it.each([
    {
      name: "the temporary folder can't be made",
      error: {
        kind: "temporary-directory-failed",
        failure: { kind: "parser-text", parser: "node", text: "no space left on device" },
      },
      detail: {
        kind: "temporary-directory-failed",
        failure: { kind: "parser-text", parser: "node", text: "no space left on device" },
      },
    },
    {
      name: "its configuration can't be written there",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "oxlint-workspace-file-unwritten",
          path: "/tmp/hone-1/.oxlintrc.json",
          detail: "no space left on device",
        },
      },
      detail: {
        kind: "oxlint-workspace-file-unwritten",
        path: "/tmp/hone-1/.oxlintrc.json",
        detail: "no space left on device",
      },
    },
  ] as const)("fails as the tool when $name", ({ error, detail }) => {
    const file = createRepoPath("web/a.ts");
    assert(file.outcome === "ok");
    vi.spyOn(temporaryDirectory, "runInTemporaryDirectory").mockReturnValue({
      outcome: "failed",
      error,
    });
    const runTyped = createRunTypedOxlint({ readTsconfig: COVERS_EVERY_FILE });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [{ file: file.value, fileName: "web/a.ts", source: "" }],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail },
    });
  });

  it("leaves a file no tsconfig covers unread, and starts no Oxlint for it", () => {
    const file = createRepoPath("tools/build.ts");
    assert(file.outcome === "ok");
    const run = vi.spyOn(command, "runTypedOxlintProcess");
    const runTyped = createRunTypedOxlint({ readTsconfig: () => undefined });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [{ file: file.value, fileName: "tools/build.ts", source: "start();" }],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        sites: [],
        unread: [file.value],
        withoutTypes: [{ reason: "no-tsconfig", file: file.value }],
        looselyTyped: [],
      },
    });
    expect(run).not.toHaveBeenCalled();
  });

  it("leaves unread only the files of the tsconfig the type checker refused, keeping the findings in the others", () => {
    const paths = everyOk({
      entries: ["api/a.ts", "web/a.ts", "web/b.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [api, web, secondWeb] = paths.value;
    vi.spyOn(command, "runTypedOxlintProcess").mockReturnValue({
      outcome: "ok",
      value:
        '{"diagnostics":[{"filename":"web/tsconfig.json","code":"typescript(tsconfig-error)","message":"Invalid tsconfig","help":"Option baseUrl is removed","labels":[]},{"filename":"api/a.ts","code":"typescript(no-floating-promises)","message":"Unhandled","labels":[{"span":{"offset":0,"line":1,"length":3}}]}],"number_of_files":3,"number_of_rules":1}',
    });
    const runTyped = createRunTypedOxlint({ readTsconfig: COVERS_EVERY_FILE });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [
        { file: api, fileName: "api/a.ts", source: "a()" },
        { file: web, fileName: "web/a.ts", source: "" },
        { file: secondWeb, fileName: "web/b.ts", source: "" },
      ],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        sites: [{ file: api, rule: FLOATING.id, line: 1, column: 1, spanText: "a()" }],
        unread: [web, secondWeb],
        withoutTypes: [
          {
            reason: "tsconfig-invalid",
            tsconfig: "web/tsconfig.json",
            refusal: { kind: "parser-text", parser: "oxlint", text: "Option baseUrl is removed" },
            files: 2,
          },
        ],
        looselyTyped: [],
      },
    });
  });

  it("drops the findings of a rule in the files whose tsconfig leaves off an option it needs, and no others", () => {
    const paths = everyOk({ entries: ["web/a.ts", "api/a.ts"] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [loose, strict] = paths.value;
    vi.spyOn(command, "runTypedOxlintProcess").mockReturnValue({
      outcome: "ok",
      value:
        '{"diagnostics":[{"filename":"web/a.ts","code":"typescript(no-unnecessary-condition)","message":"Always true","labels":[{"span":{"offset":0,"line":1,"length":3}}]},{"filename":"web/a.ts","code":"typescript(no-floating-promises)","message":"Unhandled","labels":[{"span":{"offset":0,"line":1,"length":3}}]},{"filename":"api/a.ts","code":"typescript(no-unnecessary-condition)","message":"Always true","labels":[{"span":{"offset":0,"line":1,"length":3}}]}],"number_of_files":2,"number_of_rules":2}',
    });
    const tsconfigs = new Map<string, Tsconfig>([
      [
        `${SLASHED_ROOT}/web/tsconfig.json`,
        {
          files: new Set([`${SLASHED_ROOT}/web/a.ts`]),
          references: [],
          optionsOff: ["noUncheckedIndexedAccess"],
        },
      ],
      [
        `${SLASHED_ROOT}/api/tsconfig.json`,
        { files: new Set([`${SLASHED_ROOT}/api/a.ts`]), references: [], optionsOff: [] },
      ],
    ]);
    const runTyped = createRunTypedOxlint({ readTsconfig: ({ path }) => tsconfigs.get(path) });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING, { kind: "typed", id: "typescript/no-unnecessary-condition", options: [] }],
      sources: [
        { file: loose, fileName: "web/a.ts", source: "a()" },
        { file: strict, fileName: "api/a.ts", source: "b()" },
      ],
    });

    const place = { line: 1, column: 1 };
    expect(observed).toEqual({
      outcome: "ok",
      value: {
        sites: [
          { ...place, file: loose, rule: FLOATING.id, spanText: "a()" },
          {
            ...place,
            file: strict,
            rule: "typescript/no-unnecessary-condition",
            spanText: "b()",
          },
        ],
        unread: [],
        withoutTypes: [],
        looselyTyped: [
          {
            rule: "typescript/no-unnecessary-condition",
            tsconfig: "web/tsconfig.json",
            options: ["noUncheckedIndexedAccess"],
            files: [loose],
          },
        ],
      },
    });
  });

  it("names a loose tsconfig once for two checks that share a rule", () => {
    const file = createRepoPath("web/a.ts");
    assert(file.outcome === "ok");
    vi.spyOn(command, "runTypedOxlintProcess").mockReturnValue({
      outcome: "ok",
      value: '{"diagnostics":[],"number_of_files":1,"number_of_rules":1}',
    });
    const runTyped = createRunTypedOxlint({
      readTsconfig: () => ({
        files: new Set([`${SLASHED_ROOT}/web/a.ts`]),
        references: [],
        optionsOff: ["strictNullChecks"],
      }),
    });
    const shared = {
      kind: "typed",
      id: "typescript/no-unnecessary-condition",
      options: [],
    } as const;

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [shared, shared],
      sources: [{ file: file.value, fileName: "web/a.ts", source: "a()" }],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        sites: [],
        unread: [],
        withoutTypes: [],
        looselyTyped: [
          {
            rule: shared.id,
            tsconfig: "web/tsconfig.json",
            options: ["strictNullChecks"],
            files: [file.value],
          },
        ],
      },
    });
  });

  it("names a file the type checker didn't read once, not also for the options its tsconfig leaves off", () => {
    const file = createRepoPath("web/a.ts");
    assert(file.outcome === "ok");
    vi.spyOn(command, "runTypedOxlintProcess").mockReturnValue({
      outcome: "ok",
      value:
        '{"diagnostics":[{"filename":"web/tsconfig.json","code":"typescript(tsconfig-error)","message":"Invalid tsconfig","help":"Option baseUrl is removed","labels":[]}],"number_of_files":1,"number_of_rules":1}',
    });
    const runTyped = createRunTypedOxlint({
      readTsconfig: () => ({
        files: new Set([`${SLASHED_ROOT}/web/a.ts`]),
        references: [],
        optionsOff: ["noUncheckedIndexedAccess"],
      }),
    });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [{ kind: "typed", id: "typescript/no-unnecessary-condition", options: [] }],
      sources: [{ file: file.value, fileName: "web/a.ts", source: "a()" }],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        sites: [],
        unread: [file.value],
        withoutTypes: [
          {
            reason: "tsconfig-invalid",
            tsconfig: "web/tsconfig.json",
            refusal: { kind: "parser-text", parser: "oxlint", text: "Option baseUrl is removed" },
            files: 1,
          },
        ],
        looselyTyped: [],
      },
    });
  });

  it("leaves every file unread when the type checker refused a config that covers none of them", () => {
    const file = createRepoPath("web/a.ts");
    assert(file.outcome === "ok");
    vi.spyOn(command, "runTypedOxlintProcess").mockReturnValue({
      outcome: "ok",
      value:
        '{"diagnostics":[{"filename":"/elsewhere/tsconfig.json","code":"typescript(tsconfig-error)","message":"Invalid tsconfig","labels":[]}],"number_of_files":1,"number_of_rules":1}',
    });
    const runTyped = createRunTypedOxlint({ readTsconfig: COVERS_EVERY_FILE });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [{ file: file.value, fileName: "web/a.ts", source: "" }],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        sites: [],
        unread: [file.value],
        withoutTypes: [
          {
            reason: "program-failed",
            stop: {
              kind: "refused-elsewhere",
              file: "/elsewhere/tsconfig.json",
              refusal: { kind: "parser-text", parser: "oxlint", text: "Invalid tsconfig" },
            },
            files: 1,
          },
        ],
        looselyTyped: [],
      },
    });
  });

  it("leaves every file unread when the type checker stopped", () => {
    const file = createRepoPath("web/a.ts");
    assert(file.outcome === "ok");
    vi.spyOn(command, "runTypedOxlintProcess").mockReturnValue({
      outcome: "failed",
      error: {
        kind: "oxlint-said",
        said: [{ kind: "parser-text", parser: "oxlint", text: "out of memory" }],
      },
    });
    const runTyped = createRunTypedOxlint({ readTsconfig: COVERS_EVERY_FILE });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [{ file: file.value, fileName: "web/a.ts", source: "" }],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        sites: [],
        unread: [file.value],
        withoutTypes: [
          {
            reason: "program-failed",
            stop: {
              kind: "oxlint-said",
              said: [{ kind: "parser-text", parser: "oxlint", text: "out of memory" }],
            },
            files: 1,
          },
        ],
        looselyTyped: [],
      },
    });
  });

  it.each([
    { name: "files", output: '{"diagnostics":[],"number_of_files":0,"number_of_rules":1}' },
    { name: "rules", output: '{"diagnostics":[],"number_of_files":1,"number_of_rules":0}' },
  ])("fails as the tool when Oxlint measured fewer $name than asked", ({ output }) => {
    const file = createRepoPath("web/a.ts");
    assert(file.outcome === "ok");
    vi.spyOn(command, "runTypedOxlintProcess").mockReturnValue({ outcome: "ok", value: output });
    const runTyped = createRunTypedOxlint({ readTsconfig: COVERS_EVERY_FILE });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [{ file: file.value, fileName: "web/a.ts", source: "" }],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "oxlint-typed-rules-unmeasured" } },
    });
  });

  it("fails as the tool when TypeScript throws while reading a tsconfig", () => {
    const file = createRepoPath("web/a.ts");
    assert(file.outcome === "ok");
    const readTsconfig = vi.fn<ReadTsconfig>().mockThrow(new Error("unreadable config"));
    const runTyped = createRunTypedOxlint({ readTsconfig });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [{ file: file.value, fileName: "web/a.ts", source: "" }],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "oxlint-tsconfigs-unread", detail: "unreadable config" },
      },
    });
  });

  it("gives a finding to the file it names among several", () => {
    const paths = everyOk({ entries: ["web/a.ts", "web/b.ts"] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [first, second] = paths.value;
    vi.spyOn(command, "runTypedOxlintProcess").mockReturnValue({
      outcome: "ok",
      value:
        '{"diagnostics":[{"filename":"web/b.ts","code":"typescript(no-floating-promises)","message":"Unhandled","labels":[{"span":{"offset":0,"line":1,"length":7}}]}],"number_of_files":2,"number_of_rules":1}',
    });
    const runTyped = createRunTypedOxlint({ readTsconfig: COVERS_EVERY_FILE });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [
        { file: first, fileName: "web/a.ts", source: "start();" },
        { file: second, fileName: "web/b.ts", source: "start();" },
      ],
    });

    const site = { rule: FLOATING.id, line: 1, column: 1, spanText: "start()" };
    expect(observed).toEqual({
      outcome: "ok",
      value: { sites: [{ ...site, file: second }], unread: [], withoutTypes: [], looselyTyped: [] },
    });
  });

  it("fails as the tool when Oxlint's output cannot be read", () => {
    const file = createRepoPath("web/a.ts");
    assert(file.outcome === "ok");
    vi.spyOn(command, "runTypedOxlintProcess").mockReturnValue({
      outcome: "ok",
      value: '{"diagnostics":[',
    });
    const runTyped = createRunTypedOxlint({ readTsconfig: COVERS_EVERY_FILE });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [{ file: file.value, fileName: "web/a.ts", source: "" }],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "parser-text", parser: "oxlint", text: '{"diagnostics":[' },
      },
    });
  });

  it("names a refused tsconfig that the type checker names by its whole path", () => {
    const file = createRepoPath("web/a.ts");
    assert(file.outcome === "ok");
    vi.spyOn(command, "runTypedOxlintProcess").mockReturnValue({
      outcome: "ok",
      value: `{"diagnostics":[{"filename":"${SLASHED_ROOT}/web/tsconfig.json","code":"typescript(tsconfig-error)","message":"Invalid tsconfig","labels":[]}],"number_of_files":1,"number_of_rules":1}`,
    });
    const runTyped = createRunTypedOxlint({ readTsconfig: COVERS_EVERY_FILE });

    const observed = runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [{ file: file.value, fileName: "web/a.ts", source: "" }],
    });

    const refusal = { kind: "parser-text", parser: "oxlint", text: "Invalid tsconfig" };
    const tsconfig = "web/tsconfig.json";
    expect(observed).toEqual({
      outcome: "ok",
      value: {
        sites: [],
        unread: [file.value],
        withoutTypes: [{ reason: "tsconfig-invalid", tsconfig, refusal, files: 1 }],
        looselyTyped: [],
      },
    });
  });

  it("keeps the files of one tsconfig together, so batches rebuild as few programs as they can", () => {
    const paths = everyOk({
      entries: ["web/a.ts", "api/a.ts", "web/b.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [web, api, secondWeb] = paths.value;
    const run = vi.spyOn(command, "runTypedOxlintProcess").mockReturnValue({
      outcome: "ok",
      value: '{"diagnostics":[],"number_of_files":3,"number_of_rules":1}',
    });
    const runTyped = createRunTypedOxlint({ readTsconfig: COVERS_EVERY_FILE });

    runTyped({
      cli: "/oxlint",
      folder: REPO_ROOT,
      repoRoot: REPO_ROOT,
      rules: [FLOATING],
      sources: [
        { file: web, fileName: "web/a.ts", source: "" },
        { file: api, fileName: "api/a.ts", source: "" },
        { file: secondWeb, fileName: "web/b.ts", source: "" },
      ],
    });

    expect(run).toHaveBeenCalledExactlyOnceWith({
      cli: "/oxlint",
      folder: REPO_ROOT,
      arguments: [
        "--config",
        expect.stringMatching(/\.oxlintrc\.json$/u),
        "--disable-nested-config",
        "--no-error-on-unmatched-pattern",
        "--no-ignore",
        "--type-aware",
        "--format=json",
        "--",
        "web/a.ts",
        "web/b.ts",
        "api/a.ts",
      ],
    });
  });
});
