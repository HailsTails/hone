import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  loadFailureOutcome,
  projectCommandOutcome,
  versionCommandOutcome,
} from "./command-outcome.ts";

const WALKER = "walker" as const;

const ESLINT_DISCIPLINE_CONFIG_MJS = "eslint.discipline.config.mjs";

const ESLINT_DISCIPLINE_MJS = "config/eslint.discipline.mjs";

describe("loadFailureOutcome", () => {
  it("exits 2 and prints the load failure line when an input could not be loaded", () => {
    const failureOutcome = loadFailureOutcome({
      failure: {
        kind: "file-malformed",
        path: "/repo/disciplines.json",
        detail: "Unexpected end",
      },
    });

    expect(failureOutcome).toEqual({
      code: 2,
      text: "load failure: file-malformed /repo/disciplines.json Unexpected end\n",
    });
  });

  it("exits 2 and prints the load failure line when the arguments are invalid", () => {
    const failureOutcome = loadFailureOutcome({
      failure: { kind: "arguments-invalid", detail: "--repo is required" },
    });

    expect(failureOutcome).toEqual({
      code: 2,
      text: "load failure: arguments-invalid --repo is required\n",
    });
  });

  it("exits 2 and names the runner failure when a runner failed", () => {
    const failureOutcome = loadFailureOutcome({
      failure: {
        kind: "runner-failed",
        mechanism: WALKER,
        failure: { kind: "runner-invalid-output", detail: "run rejected" },
      },
    });

    expect(failureOutcome).toEqual({
      code: 2,
      text: "load failure: runner-failed walker runner-invalid-output run rejected\n",
    });
  });
});

describe("projectCommandOutcome", () => {
  it("exits 0 and prints nothing when there are no projection writes", () => {
    const outcome = projectCommandOutcome({ result: { outcome: "ok", value: [] } });

    expect(outcome).toEqual({
      code: 0,
      text: "",
    });
  });

  it("exits 0 and prints one <path> <effect> line per projection write", () => {
    const paths = everyOk({
      entries: [ESLINT_DISCIPLINE_CONFIG_MJS, ESLINT_DISCIPLINE_MJS] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [eslintDisciplineConfigMjs, eslintDisciplineMjs] = paths.value;

    const outcome = projectCommandOutcome({
      result: {
        outcome: "ok",
        value: [
          { path: eslintDisciplineConfigMjs, effect: "written" },
          { path: eslintDisciplineMjs, effect: "unchanged" },
        ],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "eslint.discipline.config.mjs written\nconfig/eslint.discipline.mjs unchanged\n",
    });
  });

  it("exits 2 and prints the load failure line on a failure", () => {
    const outcome = projectCommandOutcome({
      result: { outcome: "failed", error: { kind: "runner-missing", mechanism: WALKER } },
    });

    expect(outcome).toEqual({ code: 2, text: "load failure: runner-missing walker\n" });
  });
});

describe("versionCommandOutcome", () => {
  it("exits 0 printing the version on its own line", () => {
    const outcome = versionCommandOutcome({ result: { outcome: "ok", value: "1.0.0" } });

    expect(outcome).toEqual({
      code: 0,
      text: "1.0.0\n",
    });
  });

  it("exits 2 printing the load failure line when the version cannot be read", () => {
    const outcome = versionCommandOutcome({
      result: {
        outcome: "failed",
        error: { kind: "file-unreadable", path: "package.json", detail: "EACCES" },
      },
    });

    expect(outcome).toEqual({
      code: 2,
      text: "load failure: file-unreadable package.json EACCES\n",
    });
  });
});
