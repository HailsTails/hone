import { afterAll, describe, expect, it, vi } from "vitest";

import type { RunnerModuleOf } from "../../src/application/ports/engine/runner-location.ts";
import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import type { VersionOneCommandRequest } from "../../src/application/ports/upgrade/version-one-command-request.ts";
import { INSTALLED_PORTS, createToolSubcommands } from "../../src/composition/run-tool-command.ts";
import { createRunnerEngines } from "../../src/composition/runner-engines.ts";
import type { ToolPorts } from "../../src/composition/tool-ports.ts";
import type { Subcommand } from "../../src/domain/command-line/command-options.ts";
import { shownPathOfRepository } from "../../src/infrastructure/command-line/installation/shown-path.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createEslintRunnerModule } from "../../src/infrastructure/engines/eslint/runner/eslint-runner-module.ts";
import { createEslintProjectionFiles } from "../../src/infrastructure/engines/eslint/runner/projection/projection-kinds.ts";
import { eslint9ToolchainModules } from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-9/eslint-9-engine.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
} from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../../src/infrastructure/engines/eslint/runner/toolchain/reused-rule-sources.ts";
import { createDefaultGitPort } from "../../src/infrastructure/git/git-port.ts";
import { createDefaultFileRemovalPort } from "../../src/infrastructure/node/file-system/file-removal-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../../src/infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { exceptionEntryParser } from "../../src/infrastructure/upgrade/discipline-exceptions-folder/exception-records.ts";
import { mapCheckRuleToVersionOneRuleId } from "../../src/infrastructure/upgrade/eslint-projection/version-one-plugins.ts";
import { createDefaultCommandRunPort } from "../install-proof/command-run-port.ts";
import { createDefaultScratchFilesPort } from "../install-proof/install-proof-ports.ts";

const INSTALL_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../..`);

const ENTRY_URL = new URL("../../src/hone.ts", import.meta.url).href;

const fileText = createDefaultFileTextPort({});

const path = createDefaultPathPort({});

const scratch = createDefaultScratchFilesPort();

const commands = createDefaultCommandRunPort();

const DEVELOPMENT_PEERS = defaultEslintToolchainPeers({
  installRoot: INSTALL_ROOT,
  installForm: "source",
});

const GIT_INIT = ["init", "-q"];

const GIT_ADD = ["add", "."];

const DONE = { outcome: "ok", value: null };

const WROTE = { outcome: "ok", value: undefined };

const RAN = { outcome: "exited", exitCode: 0, output: "" };

const SELECTION =
  '{ "version": 1, "ruleSets": {}, "clauses": { "CD-14#class-syntax": "eslint", "CD-14#static-only-class": "eslint" } }\n';

const TEAM_CONFIG =
  'import projection from "./disciplines.eslint.mjs";\n\nexport default [{ files: ["**/*.{ts,tsx,mts,cts}"] }, ...projection];\n';

const KEPT_CLASS = "export class Kept {}\n";

const NOTHING_TO_UPGRADE = /^(?![^\n]*\bhone\.config\.json\b)[^\n]+\n$/u;

const runRepoSubcommand = async (request: {
  readonly repo: string;
  readonly subcommand: Subcommand;
  readonly options: readonly string[];
  readonly ports: ToolPorts;
}) => {
  const processPort: ProcessPort = {
    arguments: ["--repo", request.repo, ...request.options],
    writeOut: vi.fn<ProcessPort["writeOut"]>(),
    writeError: vi.fn<ProcessPort["writeError"]>(),
    exitWith: vi.fn<ProcessPort["exitWith"]>(),
  };
  const command: VersionOneCommandRequest = {
    process: processPort,
    path,
    fileText,
    modules: createDefaultModuleLoaderPort({}),
    git: createDefaultGitPort(),
    exceptionRepositoryOf: request.ports.exceptionRepositoryOf,
    exceptionEntryParser,
    selectionRepositoryOf: request.ports.selectionRepositoryOf,
    shownPathOfRepository,
    moduleUrl: ENTRY_URL,
  };
  const subcommands = createToolSubcommands({ ...request.ports, ...command });
  await subcommands[request.subcommand]({ ...command, remedyInvocation: "installed-hone" });
  return {
    writes: vi.mocked(processPort.writeOut).mock.calls,
    exits: vi.mocked(processPort.exitWith).mock.calls,
  };
};

const runGit = (request: { readonly repo: string; readonly command: readonly string[] }) =>
  commands.run({
    command: "git",
    arguments: [
      "--git-dir",
      `${request.repo}/.git`,
      "--work-tree",
      request.repo,
      ...request.command,
    ],
    directory: request.repo,
  });

const createGitRepository = (request: { readonly repo: string }) => [
  commands.run({ command: "git", arguments: [...GIT_INIT, request.repo], directory: request.repo }),
  commands.run({
    command: "git",
    arguments: ["config", "--file", `${request.repo}/.git/config`, "core.autocrlf", "false"],
    directory: request.repo,
  }),
  runGit({ repo: request.repo, command: GIT_ADD }),
];

const writeVersionOneRepository = (request: {
  readonly repo: string;
  readonly folder: string;
  readonly exceptions: string;
  readonly teamConfig: string;
  readonly projection: string;
  readonly kept: { readonly file: string; readonly text: string };
}) => [
  scratch.removeTree({ path: request.repo }),
  scratch.makeDirectory({ path: `${request.repo}/${request.folder}` }),
  fileText.write({ path: `${request.repo}/disciplines.json`, text: SELECTION }),
  fileText.write({ path: `${request.repo}/discipline-exceptions.json`, text: request.exceptions }),
  fileText.write({ path: `${request.repo}/eslint.config.mjs`, text: request.teamConfig }),
  fileText.write({ path: `${request.repo}/disciplines.eslint.mjs`, text: request.projection }),
  fileText.write({ path: `${request.repo}/${request.kept.file}`, text: request.kept.text }),
];

const ESLINT_10_SLICED = path.join({
  segments: [INSTALL_ROOT, "artefacts", "upgrade-command-sliced-eslint-10"],
});

const ESLINT_9_SLICED = path.join({
  segments: [INSTALL_ROOT, "artefacts", "upgrade-command-sliced-eslint-9"],
});

const ESLINT_LINES = [
  {
    line: "eslint-10",
    sliced: ESLINT_10_SLICED,
    runnerModule: createEslintRunnerModule({
      toolchain: loadEslintToolchain({ peers: DEVELOPMENT_PEERS }),
      reusedRuleSources: createReusedRuleSourcesPort(DEVELOPMENT_PEERS),
      platform: {
        fileText,
        fileRemoval: createDefaultFileRemovalPort({}),
        modules: createDefaultModuleLoaderPort({}),
        path,
        moduleExtension: ".ts",
        readReplacedRuleId: mapCheckRuleToVersionOneRuleId,
      },
      projectionFiles: createEslintProjectionFiles(),
    }),
  },
  {
    line: "eslint-9",
    sliced: ESLINT_9_SLICED,
    runnerModule: createEslintRunnerModule({
      toolchain: loadEslintToolchain({
        peers: { location: DEVELOPMENT_PEERS.location, modules: eslint9ToolchainModules },
      }),
      reusedRuleSources: createReusedRuleSourcesPort({
        location: DEVELOPMENT_PEERS.location,
        modules: eslint9ToolchainModules,
      }),
      platform: {
        fileText,
        fileRemoval: createDefaultFileRemovalPort({}),
        modules: createDefaultModuleLoaderPort({}),
        path,
        moduleExtension: ".ts",
        readReplacedRuleId: mapCheckRuleToVersionOneRuleId,
      },
      projectionFiles: createEslintProjectionFiles(),
    }),
  },
];

const UPGRADED = path.join({ segments: [INSTALL_ROOT, "artefacts", "upgrade-command-upgraded"] });

const SWITCHED_OFF = path.join({
  segments: [INSTALL_ROOT, "artefacts", "upgrade-command-switched-off"],
});

afterAll(() => {
  scratch.removeTree({ path: UPGRADED });
  scratch.removeTree({ path: SWITCHED_OFF });
  scratch.removeTree({ path: ESLINT_10_SLICED });
  scratch.removeTree({ path: ESLINT_9_SLICED });
});

describe("hone upgrade over a real repository, through the real ports", () => {
  it("upgrades a version 1 repository, checks it with the projection current, and finds nothing left to upgrade", async () => {
    const repo = UPGRADED;
    const ports = INSTALLED_PORTS;
    const upgradedText =
      /^[^\n]+\nwrote hone\.config\.json\nwrote hone-records\/debt\/authored-class-or-this\.json\nwrote hone\.eslint\.mjs\nwrote hone\.eslint\.checks\.mjs\nwrote hone\.eslint\.d\.mts\nwrote hone\.eslint\.checks\.d\.mts\nrewrote eslint\.config\.mjs\nremoved discipline-exceptions\.json\nremoved disciplines\.eslint\.mjs\nremoved disciplines\.json\nfile-carve-out CD-14#class-syntax src\/kept\.ts -> debt authored-class-or-this#class-keyword\nauthored-class-or-this#class-keyword counted src\/kept\.ts: 1 finding\nupgrade: \D*\b1\b\D*\b0\b\D*\b0\b\D*\b0\b\D*\b1\b[^\n]*\n$/u;
    const checkedText =
      /^answered \(1\)\nauthored-class-or-this#class-keyword eslint src\/kept\.ts:1:7 export class Kept \{\} answered by debt\nassessment \(1\)\nforfeiture elsewhere: 1\b[^\n]+\nforfeiture elsewhere: 1\b[^\n]+\nverdict: pass \(partial assessment\)\n$/u;
    const made = [
      ...writeVersionOneRepository({
        repo,
        folder: "src",
        exceptions:
          '{ "version": 1, "exceptions": [{ "kind": "file-carve-out", "clause": "CD-14#class-syntax", "file": "src/kept.ts", "reason": "legacy class" }] }\n',
        teamConfig: TEAM_CONFIG,
        projection:
          'import piece0 from "../../src/infrastructure/engines/protocol/plugin-rules/class-authoring.ts";\n\nexport default [\n  {\n    name: "hone-core/piece/hone",\n    files: ["**/*.{ts,tsx,mts,cts}"],\n    plugins: { "hone": piece0 },\n    rules: { "hone/no-class-authoring": "error", "hone/no-extraneous-class": ["error",{"allowConstructorOnly":true,"allowEmpty":true,"allowStaticOnly":false,"allowWithDecorator":true}] },\n  },\n  {\n    name: "hone-core/file-records/CD-14#class-syntax",\n    files: [\n      "src/kept.ts",\n    ],\n    rules: { "hone/no-class-authoring": "off" },\n  },\n];\n',
        kept: { file: "src/kept.ts", text: KEPT_CLASS },
      }),
      ...createGitRepository({ repo }),
    ];

    const upgraded = await runRepoSubcommand({ repo, subcommand: "upgrade", options: [], ports });
    const added = runGit({ repo, command: GIT_ADD });
    const checked = await runRepoSubcommand({
      repo,
      subcommand: "check",
      options: ["--forfeiture", "elsewhere"],
      ports,
    });
    const upgradedAgain = await runRepoSubcommand({
      repo,
      subcommand: "upgrade",
      options: [],
      ports,
    });

    expect([made, upgraded, added, checked, upgradedAgain]).toEqual([
      [DONE, DONE, WROTE, WROTE, WROTE, WROTE, WROTE, RAN, RAN, RAN],
      { writes: [[{ text: expect.stringMatching(upgradedText) }]], exits: [[{ code: 0 }]] },
      RAN,
      { writes: [[{ text: expect.stringMatching(checkedText) }]], exits: [[{ code: 0 }]] },
      { writes: [[{ text: expect.stringMatching(NOTHING_TO_UPGRADE) }]], exits: [[{ code: 0 }]] },
    ]);
  });

  it("refuses when the team config switches off a check the upgrade projects, as checking the committed upgrade would, and changes nothing", async () => {
    const repo = SWITCHED_OFF;
    const refusedText =
      /^upgrade refused:\n[^\n]+\n {2}unrecorded \(1\)\n {2}authored-class-or-this#class-keyword eslint config-override src\/kept\.ts\n[^\n]+\n[^\n]+\n$/u;
    const made = [
      ...writeVersionOneRepository({
        repo,
        folder: "src",
        exceptions: '{ "version": 1, "exceptions": [] }\n',
        teamConfig:
          'import projection from "./disciplines.eslint.mjs";\n\nexport default [{ files: ["**/*.{ts,tsx,mts,cts}"] }, ...projection, { files: ["src/kept.ts"], rules: { "hone/authored-class-or-this#class-keyword": "off" } }];\n',
        projection:
          'import piece0 from "../../src/infrastructure/engines/protocol/plugin-rules/class-authoring.ts";\n\nexport default [\n  {\n    name: "hone-core/piece/hone",\n    files: ["**/*.{ts,tsx,mts,cts}"],\n    plugins: { "hone": piece0 },\n    rules: { "hone/no-class-authoring": "error", "hone/no-extraneous-class": ["error",{"allowConstructorOnly":true,"allowEmpty":true,"allowStaticOnly":false,"allowWithDecorator":true}] },\n  },\n];\n',
        kept: { file: "src/kept.ts", text: "export const kept = 1;\n" },
      }),
      ...createGitRepository({ repo }),
    ];
    const committed = runGit({
      repo,
      command: [
        "-c",
        "user.name=proof",
        "-c",
        "user.email=proof@example.test",
        "commit",
        "-qm",
        "base",
      ],
    });

    const refused = await runRepoSubcommand({
      repo,
      subcommand: "upgrade",
      options: [],
      ports: INSTALLED_PORTS,
    });
    const status = runGit({ repo, command: ["status", "--porcelain"] });

    expect([made, committed, refused, status]).toEqual([
      [DONE, DONE, WROTE, WROTE, WROTE, WROTE, WROTE, RAN, RAN, RAN],
      RAN,
      { writes: [[{ text: expect.stringMatching(refusedText) }]], exits: [[{ code: 1 }]] },
      RAN,
    ]);
  });
});

describe.each(ESLINT_LINES)(
  "hone upgrade over a real repository whose ESLint slices are not only at the root, on $line",
  ({ sliced, runnerModule }) => {
    it("carries a package slice to version 2, rewrites the package config to import it, and leaves a repository that checks the same", async () => {
      const repo = sliced;
      const ports = {
        ...INSTALLED_PORTS,
        ...createRunnerEngines({
          runnerModuleOf: vi
            .fn<RunnerModuleOf>()
            .mockResolvedValue({ outcome: "ok", value: runnerModule }),
        }),
      };
      const upgradedText =
        /^[^\n]+\nwrote hone\.config\.json\nwrote hone-records\/debt\/authored-class-or-this\.json\nwrote hone\.eslint\.mjs\nwrote hone\.eslint\.checks\.mjs\nwrote packages\/a\/hone\.eslint\.mjs\nwrote hone\.eslint\.d\.mts\nwrote hone\.eslint\.checks\.d\.mts\nwrote packages\/a\/hone\.eslint\.d\.mts\nrewrote eslint\.config\.mjs\nrewrote packages\/a\/eslint\.config\.mjs\nremoved discipline-exceptions\.json\nremoved disciplines\.eslint\.mjs\nremoved packages\/a\/disciplines\.eslint\.mjs\nremoved disciplines\.json\nfile-carve-out CD-14#class-syntax packages\/a\/kept\.ts -> debt authored-class-or-this#class-keyword\nauthored-class-or-this#class-keyword counted packages\/a\/kept\.ts: 1 finding\nupgrade: \D*\b1\b\D*\b0\b\D*\b0\b\D*\b0\b\D*\b1\b[^\n]*\n$/u;
      const checkedText =
        /^answered \(1\)\nauthored-class-or-this#class-keyword eslint packages\/a\/kept\.ts:1:7 export class Kept \{\} answered by debt\nassessment \(1\)\nforfeiture elsewhere: 1\b[^\n]+\nforfeiture elsewhere: 1\b[^\n]+\nverdict: pass \(partial assessment\)\n$/u;
      const trackedText =
        "eslint.config.mjs\nhone-records/debt/authored-class-or-this.json\nhone.config.json\nhone.eslint.checks.d.mts\nhone.eslint.checks.mjs\nhone.eslint.d.mts\nhone.eslint.mjs\npackages/a/eslint.config.mjs\npackages/a/hone.eslint.d.mts\npackages/a/hone.eslint.mjs\npackages/a/kept.ts\n";
      const made = [
        ...writeVersionOneRepository({
          repo,
          folder: "packages/a",
          exceptions:
            '{ "version": 1, "exceptions": [{ "kind": "file-carve-out", "clause": "CD-14#class-syntax", "file": "packages/a/kept.ts", "reason": "legacy class" }] }\n',
          teamConfig: TEAM_CONFIG,
          projection:
            'import piece0 from "../../src/infrastructure/engines/protocol/plugin-rules/class-authoring.ts";\n\nexport default [\n  {\n    name: "hone-core/piece/hone",\n    files: ["**/*.{ts,tsx,mts,cts}"],\n    plugins: { "hone": piece0 },\n    rules: { "hone/no-class-authoring": "error", "hone/no-extraneous-class": ["error",{"allowConstructorOnly":true,"allowEmpty":true,"allowStaticOnly":false,"allowWithDecorator":true}] },\n  },\n  {\n    name: "hone-core/file-records/CD-14#class-syntax",\n    files: [\n      "packages/a/kept.ts",\n    ],\n    rules: { "hone/no-class-authoring": "off" },\n  },\n];\n',
          kept: { file: "packages/a/kept.ts", text: KEPT_CLASS },
        }),
        fileText.write({ path: `${repo}/packages/a/eslint.config.mjs`, text: TEAM_CONFIG }),
        fileText.write({
          path: `${repo}/packages/a/disciplines.eslint.mjs`,
          text: 'import piece0 from "../../../../src/infrastructure/engines/protocol/plugin-rules/class-authoring.ts";\n\nexport default [\n  {\n    name: "hone-core/piece/hone",\n    files: ["**/*.{ts,tsx,mts,cts}"],\n    plugins: { "hone": piece0 },\n    rules: { "hone/no-class-authoring": "error", "hone/no-extraneous-class": ["error",{"allowConstructorOnly":true,"allowEmpty":true,"allowStaticOnly":false,"allowWithDecorator":true}] },\n  },\n  {\n    name: "hone-core/file-records/CD-14#class-syntax",\n    files: [\n      "kept.ts",\n    ],\n    rules: { "hone/no-class-authoring": "off" },\n  },\n];\n',
        }),
        ...createGitRepository({ repo }),
      ];

      const upgraded = await runRepoSubcommand({ repo, subcommand: "upgrade", options: [], ports });
      const added = runGit({ repo, command: GIT_ADD });
      const checked = await runRepoSubcommand({
        repo,
        subcommand: "check",
        options: ["--forfeiture", "elsewhere"],
        ports,
      });
      const upgradedAgain = await runRepoSubcommand({
        repo,
        subcommand: "upgrade",
        options: [],
        ports,
      });
      const tracked = runGit({ repo, command: ["ls-files"] });

      expect([made, upgraded, added, checked, upgradedAgain, tracked]).toEqual([
        [DONE, DONE, WROTE, WROTE, WROTE, WROTE, WROTE, WROTE, WROTE, RAN, RAN, RAN],
        { writes: [[{ text: expect.stringMatching(upgradedText) }]], exits: [[{ code: 0 }]] },
        RAN,
        { writes: [[{ text: expect.stringMatching(checkedText) }]], exits: [[{ code: 0 }]] },
        { writes: [[{ text: expect.stringMatching(NOTHING_TO_UPGRADE) }]], exits: [[{ code: 0 }]] },
        { outcome: "exited", exitCode: 0, output: trackedText },
      ]);
    });
  },
);
