import { assert, describe, expect, it, onTestFinished, vi } from "vitest";

import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import { runToolCommand } from "../../src/composition/run-tool-command.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import {
  createChildEnginesStage,
  createDefaultMeasurementExecutionPort,
} from "../../src/infrastructure/engines/protocol/child-measurement/child-measurement.ts";
import { createDefaultDirectoryTreePort } from "../../src/infrastructure/node/file-system/directory-tree-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createDefaultCommandRunPort } from "../install-proof/command-run-port.ts";

const TRACKED_TEXT = [
  "a.ts",
  "eslint.config.mjs",
  "hone.config.json",
  "hone.eslint.d.mts",
  "hone.eslint.mjs",
] as const;

describe("an engines stage measured in a child process", () => {
  it("measures a projection rewritten in the same process, past Node's module cache", async () => {
    const check = "claimed-type#non-null-assertions";
    const fileText = createDefaultFileTextPort({});
    const commands = createDefaultCommandRunPort();
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../..`);
    const repo = absolutePathSchema.parse(`${installRoot}/artefacts/child-measured-engines`);
    const cli: ProcessPort = {
      arguments: ["project", "--repo", repo],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    onTestFinished(() => {
      createDefaultDirectoryTreePort({}).remove({ path: repo });
    });
    commands.run({ command: "git", arguments: ["init", "--quiet", repo], directory: installRoot });
    fileText.write({
      path: `${repo}/hone.config.json`,
      text: `{"version":2,"ruleSets":{},"checks":{"${check}":"eslint"}}`,
    });
    fileText.write({
      path: `${repo}/eslint.config.mjs`,
      text: 'export { default } from "./hone.eslint.mjs";',
    });
    fileText.write({ path: `${repo}/a.ts`, text: "export const a = (b: string[]) => b[0]!;\n" });
    await runToolCommand({ process: cli, moduleUrl: import.meta.resolve("../../src/hone.ts") });
    commands.run({ command: "git", arguments: ["add", "--all"], directory: repo });
    const execution = createDefaultMeasurementExecutionPort();
    const located = { installRoot, repoRoot: repo, path: createDefaultPathPort({}) };
    const engines = createChildEnginesStage({ ...located, execution, moduleExtension: ".ts" });

    const tracked = everyOk({ entries: TRACKED_TEXT, resolve: createRepoPath });
    assert(tracked.outcome === "ok");
    const tree = {
      tracked: tracked.value,
      unchecked: [],
      declaredConfigRoots: [],
    };

    const before = await engines({ tree });
    fileText.write({ path: `${repo}/hone.eslint.mjs`, text: "export default [];" });
    const after = await engines({ tree });

    assert(before.outcome === "ok", "the projection as written is measured");
    assert(after.outcome === "ok", "the rewritten projection is measured");
    const [[first], [second]] = [before.value, after.value];
    assert(first !== undefined, "the projection as written has an ESLint run");
    assert(second !== undefined, "the rewritten projection has an ESLint run");
    expect({ before: first.nativeExceptions, after: second.nativeExceptions }).toEqual({
      before: [],
      after: [{ kind: "ignore", ruleSet: "hone", check, file: "a.ts" }],
    });
  });

  it("decodes the measurement while the adopter's config prints to standard output", async () => {
    const fileText = createDefaultFileTextPort({});
    const commands = createDefaultCommandRunPort();
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../..`);
    const repo = absolutePathSchema.parse(
      `${installRoot}/artefacts/child-measured-engines-printing`,
    );
    const cli: ProcessPort = {
      arguments: ["project", "--repo", repo],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    onTestFinished(() => {
      createDefaultDirectoryTreePort({}).remove({ path: repo });
    });
    commands.run({ command: "git", arguments: ["init", "--quiet", repo], directory: installRoot });
    fileText.write({
      path: `${repo}/hone.config.json`,
      text: '{"version":2,"ruleSets":{},"checks":{"claimed-type#non-null-assertions":"eslint"}}',
    });
    fileText.write({
      path: `${repo}/eslint.config.mjs`,
      text: 'console.log("adopter config loaded");\nexport { default } from "./hone.eslint.mjs";',
    });
    fileText.write({ path: `${repo}/a.ts`, text: "export const a = (b: string[]) => b[0]!;\n" });
    await runToolCommand({ process: cli, moduleUrl: import.meta.resolve("../../src/hone.ts") });
    commands.run({ command: "git", arguments: ["add", "--all"], directory: repo });
    const execution = createDefaultMeasurementExecutionPort();
    const located = { installRoot, repoRoot: repo, path: createDefaultPathPort({}) };
    const engines = createChildEnginesStage({ ...located, execution, moduleExtension: ".ts" });

    const tracked = everyOk({ entries: TRACKED_TEXT, resolve: createRepoPath });
    assert(tracked.outcome === "ok");

    const measured = await engines({
      tree: {
        unchecked: [],
        tracked: tracked.value,
        declaredConfigRoots: [],
      },
    });

    expect(measured).toMatchObject({
      outcome: "ok",
      value: [
        {
          hits: [
            {
              check: "claimed-type#non-null-assertions",
              file: "a.ts",
              anchor: { line: 1, column: 34 },
              snippet: "export const a = (b: string[]) => b[0]!;",
            },
          ],
          measured: [{ check: "claimed-type#non-null-assertions", file: "a.ts" }],
        },
      ],
    });
  });
});
