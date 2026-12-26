import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createPathPort } from "../../node/path-port.ts";
import { UNLINKED } from "../installation/package-link.ts";
import { mapRunLoadFailureToOutcome } from "./run-load-failure-outcome.ts";

const POSIX = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

const UNPLACED = { path: POSIX, repoRoot: undefined, link: UNLINKED };

describe("mapRunLoadFailureToOutcome", () => {
  it("prints the load failure as one line and exits 2, whatever the failure", () => {
    const outcome = mapRunLoadFailureToOutcome({
      shown: UNPLACED,
      upgradeCommand: undefined,
      failure: { context: "settings", failure: { kind: "config-absent", repo: "/repo" } },
    });

    expect(outcome).toEqual({
      code: 2,
      text: expect.stringMatching(
        /^load failure: config-absent \/repo\b.*\bhone\.config\.json\b.*\n$/u,
      ),
    });
  });

  it("names the installed upgrade command on the line it prints for a version 1 file", () => {
    const outcome = mapRunLoadFailureToOutcome({
      shown: UNPLACED,
      upgradeCommand: "npm exec --no -- hone upgrade --repo packages/service",
      failure: {
        context: "settings",
        failure: {
          kind: "upgrade-needed",
          path: "disciplines.json",
          outdated: "version-one-file",
        },
      },
    });

    expect(outcome).toEqual({
      code: 2,
      text: expect.stringMatching(
        /^load failure: upgrade-needed disciplines\.json\b.*\bnpm exec --no -- hone upgrade --repo packages\/service\b.*\n$/u,
      ),
    });
  });

  it("prints each failure of an engine failure on its own load failure line", () => {
    const outcome = mapRunLoadFailureToOutcome({
      shown: UNPLACED,
      upgradeCommand: undefined,
      failure: {
        context: "engines",
        failure: {
          kind: "engine-failed",
          engine: "oxlint",
          failures: [
            { kind: "tool-failed", detail: { kind: "unconverted", text: "oxlint crashed" } },
            {
              kind: "plugin-conflict",
              detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
            },
          ],
        },
      },
    });

    expect(outcome).toEqual({
      code: 2,
      text: "load failure: engine-failed oxlint tool-failed oxlint crashed\nload failure: engine-failed oxlint plugin-conflict two plugins named acme\n",
    });
  });

  it("prints each path inside the repository relative to its root", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");

    const outcome = mapRunLoadFailureToOutcome({
      shown: { path: POSIX, repoRoot: repoRoot.value, link: UNLINKED },
      upgradeCommand: undefined,
      failure: {
        context: "files",
        failure: { kind: "file-unreadable", path: "/repo/hone.config.json", detail: "EACCES" },
      },
    });

    expect(outcome).toEqual({
      code: 2,
      text: "load failure: file-unreadable hone.config.json EACCES\n",
    });
  });
});
