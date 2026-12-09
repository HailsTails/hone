import { describe, expect, it } from "vitest";

import { runLoadFailureOutcomeOf } from "./run-load-failure-outcome.ts";

describe("runLoadFailureOutcomeOf", () => {
  it("prints the load failure as one line and exits 2, whatever the failure", () => {
    const outcome = runLoadFailureOutcomeOf({
      failure: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
      upgradeCommand: undefined,
    });

    expect(outcome).toEqual({
      code: 2,
      text: "load failure: config-absent /repo holds no hone.config.json; give the folder that holds it, usually the repository root\n",
    });
  });

  it("names the upgrade command it is given on the line it prints for a version 1 file", () => {
    const outcome = runLoadFailureOutcomeOf({
      failure: {
        context: "shared",
        failure: {
          kind: "upgrade-needed",
          path: "disciplines.json",
          outdated: "version-one-file",
        },
      },
      upgradeCommand: "node /tool/tool-command.js upgrade --repo /repo",
    });

    expect(outcome).toEqual({
      code: 2,
      text: "load failure: upgrade-needed disciplines.json: this is a version 1 file; run node /tool/tool-command.js upgrade --repo /repo, which rewrites every version 1 file for this version, and commit what it writes\n",
    });
  });
});
