import { assert, describe, expect, it, vi } from "vitest";

import type {
  ProjectionSteps,
  ProjectionStepsOf,
  ProjectionStepsOptions,
} from "../../../application/ports/engine/projection-steps.ts";
import type { ProjectionRequest } from "../../../application/ports/engine/runner-module.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath, isRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import type { RunnerClause } from "../../../domain/runner/runner-module-types.ts";
import { isEveryValue } from "../../../domain/settings/every-value.ts";
import { createPathPort } from "../../node/path-port.ts";
import { mapProjectionStepsToVersionOnePort } from "./version-one-eslint-projection.ts";

const ROOTS = { repoRoot: "/repo", installRoot: "/repo/node_modules/@hailstails/hone" } as const;

const PIECE_ROOT = "/repo/node_modules/@hailstails/hone/mechanisms/eslint/CD-14";

const CLASS_SETTINGS = {
  pluginNamespace: "hone",
  pluginModule: "cd14/cd14.eslint-plugin.ts",
  rule: "no-class-authoring",
};

const PATHS = { declaredRoot: "packages/a", trackedPath: "src/a.ts" } as const;

const createSteps = () => ({
  readPlannedFiles: vi.fn<ProjectionSteps["readPlannedFiles"]>(),
  write: vi.fn<ProjectionSteps["write"]>(),
  readNamespacePlugins: vi.fn<ProjectionSteps["readNamespacePlugins"]>(),
});

const createOptions = (request: {
  readonly installRoot: AbsolutePath;
  readonly projectionFile: RepoPath;
}): ProjectionStepsOptions & { readonly projectionFile: RepoPath } => ({
  installRoot: request.installRoot,
  projectionFile: request.projectionFile,
  fileText: { exists: vi.fn(), read: vi.fn(), write: vi.fn() },
  fileRemoval: { remove: vi.fn() },
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
  moduleExtension: ".ts",
  modules: { load: vi.fn() },
});

const createClause = (request: {
  readonly address: ClauseAddress;
  readonly edition: Edition;
  readonly settings: unknown;
}): RunnerClause => ({
  address: request.address,
  anchor: { kind: "keyword", keyword: "class" },
  pieceRoot: PIECE_ROOT,
  clauseSettings: {},
  settings: request.settings,
  edition: request.edition,
});

const createRootedProjectionRequest = (request: {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly declaredConfigRoots: readonly RepoPath[];
  readonly trackedPaths: readonly RepoPath[];
  readonly clauses: readonly RunnerClause[];
  readonly records: readonly ExceptionRecord[];
}): ProjectionRequest => ({
  repoRoot: request.repoRoot,
  installRoot: request.installRoot,
  declaredConfigRoots: request.declaredConfigRoots,
  trackedPaths: request.trackedPaths,
  clauses: request.clauses,
  records: request.records,
});

const createProjectionRequest = (request: {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly address: ClauseAddress;
  readonly edition: Edition;
  readonly settings: unknown;
  readonly records: readonly ExceptionRecord[];
}): ProjectionRequest =>
  createRootedProjectionRequest({
    repoRoot: request.repoRoot,
    installRoot: request.installRoot,
    declaredConfigRoots: [],
    trackedPaths: [],
    clauses: [
      createClause({
        address: request.address,
        edition: request.edition,
        settings: request.settings,
      }),
    ],
    records: request.records,
  });

const createClauseWideCarveOut = (request: {
  readonly clause: ClauseAddress;
}): ExceptionRecord => ({
  kind: "clause-wide-carve-out",
  clause: request.clause,
  mechanism: "eslint",
  reason: "the clause is carved out everywhere",
  whyChain: {
    whys: [
      { why: "why one", because: "because one", evidence: "evidence one" },
      { why: "why two", because: "because two", evidence: "evidence two" },
      { why: "why three", because: "because three", evidence: "evidence three" },
      { why: "why four", because: "because four", evidence: "evidence four" },
      { why: "why five", because: "because five", evidence: "evidence five" },
    ],
    rootCause: "the root cause",
    owner: "the owner",
  },
});

describe("mapProjectionStepsToVersionOnePort", () => {
  it("hands the steps the selected rule inputs, the settings file and the projection file", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    assert(isEveryValue(PATHS, isRepoPath));
    const { declaredRoot, trackedPath } = PATHS;
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const edition = createEdition("2");
    assert(edition.outcome === "ok");
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const steps = createSteps();
    steps.readPlannedFiles.mockResolvedValue({ outcome: "ok", value: [] });
    const options = createOptions({ installRoot, projectionFile: projectionFile.value });
    const request = createRootedProjectionRequest({
      repoRoot,
      installRoot,
      declaredConfigRoots: [declaredRoot],
      trackedPaths: [trackedPath],
      clauses: [
        createClause({ address: address.value, edition: edition.value, settings: CLASS_SETTINGS }),
      ],
      records: [],
    });

    await mapProjectionStepsToVersionOnePort(vi.fn<ProjectionStepsOf>().mockReturnValue(steps))(
      options,
    ).inspect(request);

    const plannedCalls = steps.readPlannedFiles.mock.calls;
    expect(plannedCalls).toEqual([
      [
        {
          repoRoot,
          installRoot,
          declaredConfigRoots: [declaredRoot],
          trackedPaths: [trackedPath],
          settingsFile: "disciplines.json",
          projectionFile: projectionFile.value,
          rules: [
            {
              pieceRoot: PIECE_ROOT,
              settings: CLASS_SETTINGS,
              edition: edition.value,
              checkOptions: { kind: "piece" },
            },
          ],
        },
      ],
    ]);
  });

  it("gives the planned files with the rule id of each clause by its address", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const classAddress = createClauseAddress("CD-14#class-syntax");
    assert(classAddress.outcome === "ok");
    const forOfAddress = createClauseAddress("CD-15#for-of");
    assert(forOfAddress.outcome === "ok");
    const forOfSettings = {
      pluginNamespace: "loops",
      pluginModule: "loops.eslint-plugin.ts",
      rule: "no-for-of",
    };
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const planned = createRepoPath("packages/a/team.eslint.mjs");
    assert(planned.outcome === "ok");
    const steps = createSteps();
    steps.readPlannedFiles.mockResolvedValue({ outcome: "ok", value: [planned.value] });
    const options = createOptions({ installRoot, projectionFile: projectionFile.value });
    const request = createRootedProjectionRequest({
      repoRoot,
      installRoot,
      declaredConfigRoots: [],
      trackedPaths: [],
      clauses: [
        createClause({
          address: classAddress.value,
          edition: edition.value,
          settings: CLASS_SETTINGS,
        }),
        createClause({
          address: forOfAddress.value,
          edition: edition.value,
          settings: forOfSettings,
        }),
      ],
      records: [],
    });
    const versionOneProjectionOf = mapProjectionStepsToVersionOnePort(
      vi.fn<ProjectionStepsOf>().mockReturnValue(steps),
    );
    const port = versionOneProjectionOf(options);

    const inspection = await port.inspect(request);

    expect(inspection).toEqual({
      outcome: "ok",
      value: {
        files: [planned.value],
        clauseRuleIds: [
          { clause: classAddress.value, ruleId: "hone/no-class-authoring" },
          { clause: forOfAddress.value, ruleId: "loops/no-for-of" },
        ],
      },
    });
  });

  it("fails inspecting a clause that fails selection for settings outside the schema without calling the steps", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const steps = createSteps();
    const options = createOptions({ installRoot, projectionFile: projectionFile.value });
    const request = createProjectionRequest({
      repoRoot,
      installRoot,
      address: address.value,
      edition: edition.value,
      settings: { rule: 1 },
      records: [],
    });
    const versionOneProjectionOf = mapProjectionStepsToVersionOnePort(
      vi.fn<ProjectionStepsOf>().mockReturnValue(steps),
    );
    const port = versionOneProjectionOf(options);

    const inspection = await port.inspect(request);

    const plannedCalls = steps.readPlannedFiles.mock.calls;
    expect(plannedCalls).toEqual([]);
    expect(inspection).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail: {
            kind: "settings-refused",
            fields: [
              { kind: "field-refused", path: ["pluginNamespace"], refusal: { kind: "missing" } },
              {
                kind: "field-refused",
                path: ["rule"],
                refusal: { kind: "wrong-type", type: "string" },
              },
              { kind: "field-refused", path: ["pluginModule"], refusal: { kind: "missing" } },
            ],
          },
        },
      ],
    });
  });

  it("fails inspecting a clause that fails selection for a namespace its rule set does not own without calling the steps", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const address = createClauseAddress("acme/ACME-2#scratch-files");
    assert(address.outcome === "ok");
    const ruleSet = createRuleSetName("acme");
    assert(ruleSet.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const steps = createSteps();
    const options = createOptions({ installRoot, projectionFile: projectionFile.value });
    const request = createProjectionRequest({
      repoRoot,
      installRoot,
      address: address.value,
      edition: edition.value,
      settings: { ...CLASS_SETTINGS, pluginNamespace: "other" },
      records: [],
    });
    const versionOneProjectionOf = mapProjectionStepsToVersionOnePort(
      vi.fn<ProjectionStepsOf>().mockReturnValue(steps),
    );
    const port = versionOneProjectionOf(options);

    const inspection = await port.inspect(request);

    const plannedCalls = steps.readPlannedFiles.mock.calls;
    expect(plannedCalls).toEqual([]);
    expect(inspection).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail: {
            kind: "namespace-not-owned",
            namespace: "other",
            ruleSet: ruleSet.value,
            prefix: "acme-",
          },
        },
      ],
    });
  });

  it("fails preparing a clause that fails selection without calling the steps", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const address = createClauseAddress("acme/ACME-2#scratch-files");
    assert(address.outcome === "ok");
    const ruleSet = createRuleSetName("acme");
    assert(ruleSet.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const steps = createSteps();
    const options = createOptions({ installRoot, projectionFile: projectionFile.value });
    const request = createProjectionRequest({
      repoRoot,
      installRoot,
      address: address.value,
      edition: edition.value,
      settings: { ...CLASS_SETTINGS, pluginNamespace: "other" },
      records: [createClauseWideCarveOut({ clause: address.value })],
    });
    const versionOneProjectionOf = mapProjectionStepsToVersionOnePort(
      vi.fn<ProjectionStepsOf>().mockReturnValue(steps),
    );
    const port = versionOneProjectionOf(options);

    const prepared = await port.prepare(request);

    const writeCalls = steps.write.mock.calls;
    expect(writeCalls).toEqual([]);
    expect(prepared).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail: {
            kind: "namespace-not-owned",
            namespace: "other",
            ruleSet: ruleSet.value,
            prefix: "acme-",
          },
        },
      ],
    });
  });

  it("passes on a step's failure when inspecting", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const steps = createSteps();
    steps.readPlannedFiles.mockResolvedValue({
      outcome: "failed",
      error: [
        { kind: "tool-failed", detail: { kind: "unconverted", text: "the roots cannot be read" } },
      ],
    });
    const options = createOptions({ installRoot, projectionFile: projectionFile.value });
    const request = createProjectionRequest({
      repoRoot,
      installRoot,
      address: address.value,
      edition: edition.value,
      settings: CLASS_SETTINGS,
      records: [],
    });
    const projectionStepsOf = vi.fn<ProjectionStepsOf>().mockReturnValue(steps);
    const versionOneProjectionOf = mapProjectionStepsToVersionOnePort(projectionStepsOf);
    const port = versionOneProjectionOf(options);

    const inspection = await port.inspect(request);

    const stepsCalls = vi.mocked(projectionStepsOf).mock.calls;

    expect(stepsCalls).toEqual([[options]]);
    expect(inspection).toEqual({
      outcome: "failed",
      error: [
        { kind: "tool-failed", detail: { kind: "unconverted", text: "the roots cannot be read" } },
      ],
    });
  });

  it("hands write the file-record off block built from the records", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const steps = createSteps();
    const options = createOptions({ installRoot, projectionFile: projectionFile.value });
    const request = createProjectionRequest({
      repoRoot,
      installRoot,
      address: address.value,
      edition: edition.value,
      settings: CLASS_SETTINGS,
      records: [
        {
          kind: "file-carve-out",
          clause: address.value,
          mechanism: "eslint",
          file: projectionFile.value,
        },
      ],
    });

    await mapProjectionStepsToVersionOnePort(vi.fn<ProjectionStepsOf>().mockReturnValue(steps))(
      options,
    ).prepare(request);

    const writeCalls = steps.write.mock.calls;
    expect(writeCalls).toEqual([
      [
        {
          repoRoot,
          installRoot,
          declaredConfigRoots: [],
          trackedPaths: [],
          settingsFile: "disciplines.json",
          projectionFile: projectionFile.value,
          rules: [
            {
              pieceRoot: PIECE_ROOT,
              settings: CLASS_SETTINGS,
              edition: edition.value,
              checkOptions: { kind: "piece" },
            },
          ],
          offBlocks: [
            {
              category: "file-records",
              label: "CD-14#class-syntax",
              ruleIds: ["hone/no-class-authoring"],
              scope: { kind: "files", files: ["team.eslint.mjs"] },
            },
          ],
        },
      ],
    ]);
  });
  it("returns the writes of the step", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const steps = createSteps();
    steps.write.mockResolvedValue({
      outcome: "ok",
      value: [{ path: projectionFile.value, effect: "written" }],
    });
    const options = createOptions({ installRoot, projectionFile: projectionFile.value });
    const request = createProjectionRequest({
      repoRoot,
      installRoot,
      address: address.value,
      edition: edition.value,
      settings: CLASS_SETTINGS,
      records: [],
    });
    const versionOneProjectionOf = mapProjectionStepsToVersionOnePort(
      vi.fn<ProjectionStepsOf>().mockReturnValue(steps),
    );
    const port = versionOneProjectionOf(options);

    const prepared = await port.prepare(request);

    expect(prepared).toEqual({
      outcome: "ok",
      value: [{ path: projectionFile.value, effect: "written" }],
    });
  });

  it("hands write the clause-wide off block for every file", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    assert(isEveryValue(PATHS, isRepoPath));
    const { declaredRoot, trackedPath } = PATHS;
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const edition = createEdition("2");
    assert(edition.outcome === "ok");
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const steps = createSteps();
    steps.write.mockResolvedValue({ outcome: "ok", value: [] });
    const options = createOptions({ installRoot, projectionFile: projectionFile.value });
    const request = createRootedProjectionRequest({
      repoRoot,
      installRoot,
      declaredConfigRoots: [declaredRoot],
      trackedPaths: [trackedPath],
      clauses: [
        createClause({ address: address.value, edition: edition.value, settings: CLASS_SETTINGS }),
      ],
      records: [createClauseWideCarveOut({ clause: address.value })],
    });

    await mapProjectionStepsToVersionOnePort(vi.fn<ProjectionStepsOf>().mockReturnValue(steps))(
      options,
    ).prepare(request);

    const writeCalls = steps.write.mock.calls;
    expect(writeCalls).toEqual([
      [
        {
          repoRoot,
          installRoot,
          declaredConfigRoots: [declaredRoot],
          trackedPaths: [trackedPath],
          settingsFile: "disciplines.json",
          projectionFile: projectionFile.value,
          rules: [
            {
              pieceRoot: PIECE_ROOT,
              settings: CLASS_SETTINGS,
              edition: edition.value,
              checkOptions: { kind: "piece" },
            },
          ],
          offBlocks: [
            {
              category: "clause-wide-carve-out",
              label: "CD-14#class-syntax",
              ruleIds: ["hone/no-class-authoring"],
              scope: { kind: "every-file" },
            },
          ],
        },
      ],
    ]);
  });

  it("returns a projection with no version 1 plugin import as it was, calling no step", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const steps = createSteps();
    const options = createOptions({ installRoot, projectionFile: projectionFile.value });
    const projection = createProjectionRequest({
      repoRoot,
      installRoot,
      address: address.value,
      edition: edition.value,
      settings: CLASS_SETTINGS,
      records: [],
    });
    const text = 'import tseslint from "typescript-eslint";\nexport default [];\n';
    const versionOneProjectionOf = mapProjectionStepsToVersionOnePort(
      vi.fn<ProjectionStepsOf>().mockReturnValue(steps),
    );
    const port = versionOneProjectionOf(options);

    const mapped = await port.mapImportsToVersionTwo({
      projection,
      file: projectionFile.value,
      text,
    });

    const readCalls = steps.readNamespacePlugins.mock.calls;
    expect(readCalls).toEqual([]);
    expect(mapped).toEqual({ outcome: "ok", value: { text, droppedNamespaces: [] } });
  });

  it("asks for the plugin of each version 1 import in the file, with the selected rule inputs", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    assert(isEveryValue(PATHS, isRepoPath));
    const { declaredRoot, trackedPath } = PATHS;
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const edition = createEdition("2");
    assert(edition.outcome === "ok");
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const importingFile = createRepoPath("packages/a/team.eslint.mjs");
    assert(importingFile.outcome === "ok");
    const steps = createSteps();
    steps.readNamespacePlugins.mockResolvedValue({ outcome: "ok", value: [] });
    const options = createOptions({ installRoot, projectionFile: projectionFile.value });
    const request = createRootedProjectionRequest({
      repoRoot,
      installRoot,
      declaredConfigRoots: [declaredRoot],
      trackedPaths: [trackedPath],
      clauses: [
        createClause({ address: address.value, edition: edition.value, settings: CLASS_SETTINGS }),
      ],
      records: [],
    });
    const text =
      'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js";';

    await mapProjectionStepsToVersionOnePort(vi.fn<ProjectionStepsOf>().mockReturnValue(steps))(
      options,
    ).mapImportsToVersionTwo({ projection: request, file: importingFile.value, text });

    const readCalls = steps.readNamespacePlugins.mock.calls;
    expect(readCalls).toEqual([
      [
        {
          repoRoot,
          installRoot,
          declaredConfigRoots: [declaredRoot],
          trackedPaths: [trackedPath],
          settingsFile: "disciplines.json",
          projectionFile: projectionFile.value,
          rules: [
            {
              pieceRoot: PIECE_ROOT,
              settings: CLASS_SETTINGS,
              edition: edition.value,
              checkOptions: { kind: "piece" },
            },
          ],
          file: importingFile.value,
          requested: [{ namespace: "hone", importName: "piece0" }],
        },
      ],
    ]);
  });

  it("rewrites the text with the statements the step returns", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const steps = createSteps();
    steps.readNamespacePlugins.mockResolvedValue({
      outcome: "ok",
      value: [
        {
          namespace: "hone",
          importName: "piece0",
          imports: [
            'import piece0_create from "./node_modules/@hailstails/hone/namespace-plugin";',
          ],
          plugin: 'piece0_create({ namespace: "hone", rules: {} })',
          rules: ["no-class-authoring"],
        },
      ],
    });
    const options = createOptions({ installRoot, projectionFile: projectionFile.value });
    const request = createProjectionRequest({
      repoRoot,
      installRoot,
      address: address.value,
      edition: edition.value,
      settings: CLASS_SETTINGS,
      records: [],
    });
    const text = `import piece0 from "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js";
import tseslint from "typescript-eslint";
`;
    const versionOneProjectionOf = mapProjectionStepsToVersionOnePort(
      vi.fn<ProjectionStepsOf>().mockReturnValue(steps),
    );
    const port = versionOneProjectionOf(options);

    const mapped = await port.mapImportsToVersionTwo({
      projection: request,
      file: projectionFile.value,
      text,
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        text: `import piece0_create from "./node_modules/@hailstails/hone/namespace-plugin";
const piece0 = piece0_create({ namespace: "hone", rules: {} });
import tseslint from "typescript-eslint";
`,
        droppedNamespaces: [],
      },
    });
  });
});
