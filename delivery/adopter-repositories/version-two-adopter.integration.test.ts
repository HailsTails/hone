import { afterAll, describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createDefaultCommandRunPort } from "../install-proof/command-run-port.ts";
import { createDefaultScratchFilesPort } from "../install-proof/install-proof-ports.ts";

const fileText = createDefaultFileTextPort({});

const path = createDefaultPathPort({});

const scratch = createDefaultScratchFilesPort();

const commands = createDefaultCommandRunPort();

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const TOOL_COMMAND_FILE = `${INSTALL_ROOT}/src/hone.ts`;

const JUDGED_AGAINST_A_BASE = `${INSTALL_ROOT}/artefacts/version-two-adopter-judged-against-a-base`;

const MOVED_SINCE_THE_BASE = `${INSTALL_ROOT}/artefacts/version-two-adopter-moved-since-the-base`;

const EACH_STEP_IS_A_PROCESS_MILLISECONDS = 120_000;

const CONFIG = `{
  "version": 2,
  "ruleSets": {},
  "checks": {
    "authored-class-or-this#class-keyword": "eslint",
    "authored-class-or-this#static-members-only": "not-adopted",
    "claimed-type#cast-to-any": "walker",
    "claimed-type#unlisted-cast-site": "not-adopted",
    "claimed-type#non-null-assertions": "not-adopted"
  },
  "exclude": []
}
`;

const ESLINT_CONFIG = `import hone from "./hone.eslint.mjs";
export default [...hone];
`;

const CAST_SOURCE = "export const parsed = JSON.parse(text) as any;\n";

const TOUCHED_CAST_SOURCE = "export const parsed = JSON.parse(raw) as any;\n";

const RECORD_DEBT = [TOOL_COMMAND_FILE, "record-debt", "--repo", ".", "--base-revision", "HEAD"];

const CHECK = [TOOL_COMMAND_FILE, "check", "--repo", ".", "--base-revision", "HEAD"];

const PRUNE_DEBT = [TOOL_COMMAND_FILE, "prune-debt", "--repo", ".", "--base-revision", "HEAD"];

const GIT_COMMIT = [
  "-c",
  "user.name=adopter",
  "-c",
  "user.email=adopter@example.test",
  "-c",
  "commit.gpgsign=false",
  "commit",
  "-q",
  "-m",
  "commit",
];

const DONE = { outcome: "ok", value: null };

const WRITTEN = { outcome: "ok", value: undefined };

const GIT_DONE = { outcome: "exited", exitCode: 0, output: "" };

const PASSED = { outcome: "exited", exitCode: 0, output: expect.any(String) };

const FAILED = { outcome: "exited", exitCode: 1, output: expect.any(String) };

const PROJECTED_REPO = {
  made: [DONE, DONE, WRITTEN, WRITTEN, WRITTEN, GIT_DONE, GIT_DONE],
  projected: PASSED,
  committed: [GIT_DONE, GIT_DONE],
};

const DEBT_ON_CAST = `{
  "version": 2,
  "records": [
    {
      "answers": "claimed-type#cast-to-any",
      "file": "src/cast.ts",
      "findings": 1
    }
  ]
}
`;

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

const createProjectedRepository = (request: { readonly repo: string }) => {
  const { repo } = request;
  const made = [
    scratch.removeTree({ path: repo }),
    scratch.makeDirectory({ path: `${repo}/src` }),
    fileText.write({ path: `${repo}/hone.config.json`, text: CONFIG }),
    fileText.write({ path: `${repo}/eslint.config.mjs`, text: ESLINT_CONFIG }),
    fileText.write({ path: `${repo}/src/cast.ts`, text: CAST_SOURCE }),
    commands.run({ command: "git", arguments: ["init", "-q", repo], directory: repo }),
    commands.run({
      command: "git",
      arguments: ["config", "--file", `${repo}/.git/config`, "core.autocrlf", "false"],
      directory: repo,
    }),
  ];
  const projected = commands.run({
    command: "node",
    arguments: [TOOL_COMMAND_FILE, "project", "--repo", "."],
    directory: repo,
  });
  const committed = [
    runGit({ repo, command: ["add", "-A"] }),
    runGit({ repo, command: GIT_COMMIT }),
  ];
  return { made, projected, committed };
};

afterAll(() => {
  scratch.removeTree({ path: JUDGED_AGAINST_A_BASE });
  scratch.removeTree({ path: MOVED_SINCE_THE_BASE });
});

describe("a version 2 adopter's repository judged against a real git base, run as the real tool command", () => {
  it(
    "cannot judge debt with no base, passes when nothing changed, fails on a new violation, and forfeits debt on a file the change touched",
    () => {
      const repo = JUDGED_AGAINST_A_BASE;
      const debtFile = `${repo}/hone-records/debt/claimed-type.json`;
      const prepared = createProjectedRepository({ repo });

      const recorded = commands.run({ command: "node", arguments: RECORD_DEBT, directory: repo });
      const debtRecorded = fileText.read({ path: debtFile });
      const committedDebt = [
        runGit({ repo, command: ["add", "-A"] }),
        runGit({ repo, command: GIT_COMMIT }),
      ];
      const noBase = commands.run({
        command: "node",
        arguments: [TOOL_COMMAND_FILE, "check", "--repo", "."],
        directory: repo,
      });
      const unchanged = commands.run({ command: "node", arguments: CHECK, directory: repo });
      const addedCast = [
        fileText.write({
          path: `${repo}/src/added.ts`,
          text: "export const added = JSON.parse(text) as any;\n",
        }),
        runGit({ repo, command: ["add", "-A"] }),
      ];
      const added = commands.run({ command: "node", arguments: CHECK, directory: repo });
      const rewritten = fileText.write({ path: `${repo}/src/cast.ts`, text: TOUCHED_CAST_SOURCE });
      const touched = commands.run({ command: "node", arguments: CHECK, directory: repo });
      const pruned = commands.run({ command: "node", arguments: PRUNE_DEBT, directory: repo });
      const debtAfterPruning = fileText.exists({ path: debtFile });

      expect({
        prepared,
        steps: [committedDebt, addedCast, rewritten],
        runs: [recorded, noBase, unchanged, added, touched, pruned],
        debt: [debtRecorded, debtAfterPruning],
      }).toEqual({
        prepared: PROJECTED_REPO,
        steps: [[GIT_DONE, GIT_DONE], [WRITTEN, GIT_DONE], WRITTEN],
        runs: [PASSED, FAILED, PASSED, FAILED, FAILED, PASSED],
        debt: [{ outcome: "ok", value: DEBT_ON_CAST }, "absent"],
      });
    },
    EACH_STEP_IS_A_PROCESS_MILLISECONDS,
  );

  it(
    "refuses debt held at a path git moved until record-debt repoints it, keeps it across the pure move, and forfeits it once the moved file is edited",
    () => {
      const repo = MOVED_SINCE_THE_BASE;
      const debtFile = `${repo}/hone-records/debt/claimed-type.json`;
      const prepared = createProjectedRepository({ repo });

      const recorded = commands.run({ command: "node", arguments: RECORD_DEBT, directory: repo });
      const movedCast = [
        runGit({ repo, command: ["add", "-A"] }),
        runGit({ repo, command: GIT_COMMIT }),
        runGit({ repo, command: ["mv", "src/cast.ts", "src/moved.ts"] }),
      ];
      const moved = commands.run({ command: "node", arguments: CHECK, directory: repo });
      const debtMoved = fileText.read({ path: debtFile });
      const repointed = commands.run({ command: "node", arguments: RECORD_DEBT, directory: repo });
      const debtRepointed = fileText.read({ path: debtFile });
      const kept = commands.run({ command: "node", arguments: CHECK, directory: repo });
      const rewritten = fileText.write({ path: `${repo}/src/moved.ts`, text: TOUCHED_CAST_SOURCE });
      const edited = commands.run({ command: "node", arguments: CHECK, directory: repo });
      const pruned = commands.run({ command: "node", arguments: PRUNE_DEBT, directory: repo });
      const debtAfterPruning = fileText.exists({ path: debtFile });

      expect({
        prepared,
        steps: [movedCast, rewritten],
        runs: [recorded, moved, repointed, kept, edited, pruned],
        debt: [debtMoved, debtRepointed, debtAfterPruning],
      }).toEqual({
        prepared: PROJECTED_REPO,
        steps: [[GIT_DONE, GIT_DONE, GIT_DONE], WRITTEN],
        runs: [PASSED, FAILED, PASSED, PASSED, FAILED, PASSED],
        debt: [
          { outcome: "ok", value: DEBT_ON_CAST },
          {
            outcome: "ok",
            value: `{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type#cast-to-any",\n      "file": "src/moved.ts",\n      "findings": 1\n    }\n  ]\n}\n`,
          },
          "absent",
        ],
      });
    },
    EACH_STEP_IS_A_PROCESS_MILLISECONDS,
  );
});
