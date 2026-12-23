import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  loadFailureOutcome,
  projectCommandOutcome,
  versionCommandOutcome,
} from "./command-outcome.ts";

const WALKER = "walker" as const;

describe("loadFailureOutcome", () => {
  it("exits 2 and prints the load failure line when an input could not be loaded", () => {
    const outcome = loadFailureOutcome({
      failure: {
        kind: "file-malformed",
        path: "/repo/disciplines.json",
        detail: { kind: "unconverted", text: "Unexpected end" },
      },
    });

    expect(outcome).toEqual({
      code: 2,
      text: "load failure: file-malformed /repo/disciplines.json Unexpected end\n",
    });
  });

  it("exits 2 and prints the load failure line when the arguments are invalid", () => {
    const outcome = loadFailureOutcome({
      failure: { kind: "arguments-invalid", problem: { kind: "repo-unresolvable", given: "src" } },
    });

    expect(outcome).toEqual({
      code: 2,
      text: expect.stringMatching(/^load failure: arguments-invalid --repo src\b.*\n$/u),
    });
  });

  it("exits 2 and names the runner failure when a runner failed", () => {
    const outcome = loadFailureOutcome({
      failure: {
        kind: "runner-failed",
        mechanism: WALKER,
        failures: [
          { kind: "runner-invalid-output", detail: { kind: "call-threw", detail: "run rejected" } },
        ],
      },
    });

    expect(outcome).toEqual({
      code: 2,
      text: expect.stringMatching(
        /^load failure: runner-failed walker runner-invalid-output .*\brun rejected\n$/u,
      ),
    });
  });
});

describe("projectCommandOutcome", () => {
  it("exits 0 and prints nothing when there are no projection writes", () => {
    const outcome = projectCommandOutcome({ result: { outcome: "ok", value: [] } });

    expect(outcome).toEqual({ code: 0, text: "" });
  });

  it("exits 0 and prints one <path> <effect> line per projection write", () => {
    const paths = everyOk({
      entries: ["eslint.discipline.config.mjs", "config/eslint.discipline.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [written, unchanged] = paths.value;

    const outcome = projectCommandOutcome({
      result: {
        outcome: "ok",
        value: [
          { path: written, effect: "written" },
          { path: unchanged, effect: "unchanged" },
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

    expect(outcome).toEqual({ code: 0, text: "1.0.0\n" });
  });

  it("exits 2 printing the load failure line when the version cannot be read", () => {
    const outcome = versionCommandOutcome({
      result: {
        outcome: "failed",
        error: {
          kind: "file-unreadable",
          path: "package.json",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
    });

    expect(outcome).toEqual({
      code: 2,
      text: "load failure: file-unreadable package.json EACCES\n",
    });
  });
});
