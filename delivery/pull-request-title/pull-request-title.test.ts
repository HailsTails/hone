import { describe, expect, it, vi } from "vitest";

import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import { runPullRequestTitleCheck } from "./pull-request-title.ts";

const createProcessPort = (request: { readonly arguments: readonly string[] }): ProcessPort => ({
  arguments: request.arguments,
  writeOut: vi.fn<ProcessPort["writeOut"]>(),
  writeError: vi.fn<ProcessPort["writeError"]>(),
  exitWith: vi.fn<ProcessPort["exitWith"]>(),
});

const mapProcessToOutput = (request: { readonly process: ProcessPort }) => ({
  writes: vi.mocked(request.process.writeOut).mock.calls,
  errors: vi.mocked(request.process.writeError).mock.calls,
  exits: vi.mocked(request.process.exitWith).mock.calls,
});

describe("runPullRequestTitleCheck", () => {
  it("passes a conventional title and says what it reads", () => {
    const processPort = createProcessPort({
      arguments: ["feat(release)!: prepare release pull requests"],
    });

    runPullRequestTitleCheck({ process: processPort });

    const output = mapProcessToOutput({ process: processPort });

    expect(output).toEqual({
      writes: [[{ text: "pull request title: feat, release scope, breaking\n" }]],
      errors: [],
      exits: [[{ code: 0 }]],
    });
  });

  it("passes a title without a scope as compatible", () => {
    const processPort = createProcessPort({ arguments: ["docs: write the compatibility policy"] });

    runPullRequestTitleCheck({ process: processPort });

    const output = mapProcessToOutput({ process: processPort });

    expect(output).toEqual({
      writes: [[{ text: "pull request title: docs, no scope, compatible\n" }]],
      errors: [],
      exits: [[{ code: 0 }]],
    });
  });

  it("fails a title that is not shaped as a conventional subject", () => {
    const processPort = createProcessPort({ arguments: ["Keep versions out of the docs"] });

    runPullRequestTitleCheck({ process: processPort });

    const output = mapProcessToOutput({ process: processPort });

    expect(output).toEqual({
      writes: [],
      errors: [
        [
          {
            text: 'pull request title "Keep versions out of the docs" is not a conventional commit subject. A pull request title is its squash commit\'s subject on main, so it must read type(scope)!: description, with an optional lowercase scope, ! only for a breaking change, and type one of feat, fix, perf, revert, docs, refactor, test, build, ci, chore, style.\n',
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("fails a title whose type is not in the list", () => {
    const processPort = createProcessPort({ arguments: ["feature: add a release script"] });

    runPullRequestTitleCheck({ process: processPort });

    const output = mapProcessToOutput({ process: processPort });

    expect(output).toEqual({
      writes: [],
      errors: [
        [
          {
            text: 'pull request title "feature: add a release script" has the unknown type feature. A pull request title is its squash commit\'s subject on main, so it must read type(scope)!: description, with an optional lowercase scope, ! only for a breaking change, and type one of feat, fix, perf, revert, docs, refactor, test, build, ci, chore, style.\n',
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it.each([[[]], [["feat: one", "feat: two"]]])(
    "exits 2 with its usage when not given exactly one title: %j",
    (titleArguments) => {
      const processPort = createProcessPort({ arguments: titleArguments });

      runPullRequestTitleCheck({ process: processPort });

      const output = mapProcessToOutput({ process: processPort });

      expect(output).toEqual({
        writes: [],
        errors: [[{ text: "usage: pull-request-title <title>\n" }]],
        exits: [[{ code: 2 }]],
      });
    },
  );
});
