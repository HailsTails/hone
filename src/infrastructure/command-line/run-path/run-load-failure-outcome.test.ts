import { describe, expect, it } from "vitest";

import { mapRunLoadFailureToOutcome } from "./run-load-failure-outcome.ts";

describe("mapRunLoadFailureToOutcome", () => {
  it("prints the load failure as one line and exits 2, whatever the failure", () => {
    const outcome = mapRunLoadFailureToOutcome({
      upgradeCommand: undefined,
      failure: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
    });

    expect(outcome).toEqual({
      code: 2,
      text: "load failure: config-absent /repo holds no hone.config.json; give the folder that holds it, usually the repository root\n",
    });
  });

  it("names the installed upgrade command on the line it prints for a version 1 file", () => {
    const outcome = mapRunLoadFailureToOutcome({
      upgradeCommand: "npm exec --no -- hone upgrade --repo packages/service",
      failure: {
        context: "shared",
        failure: {
          kind: "upgrade-needed",
          path: "disciplines.json",
          outdated: "version-one-file",
        },
      },
    });

    expect(outcome).toEqual({
      code: 2,
      text: "load failure: upgrade-needed disciplines.json: this is a version 1 file; run npm exec --no -- hone upgrade --repo packages/service, which rewrites every version 1 file for this version, and commit what it writes\n",
    });
  });

  it("prints each failure of an engine failure on its own load failure line", () => {
    const outcome = mapRunLoadFailureToOutcome({
      upgradeCommand: undefined,
      failure: {
        context: "engines",
        failure: {
          kind: "engine-failed",
          engine: "oxlint",
          failures: [
            { kind: "tool-failed", detail: "oxlint crashed" },
            { kind: "plugin-conflict", detail: "two plugins named acme" },
          ],
        },
      },
    });

    expect(outcome).toEqual({
      code: 2,
      text: "load failure: engine-failed oxlint tool-failed oxlint crashed\nload failure: engine-failed oxlint plugin-conflict two plugins named acme\n",
    });
  });
});
