import { describe, expect, it } from "vitest";

import type { SubjectRejection } from "../commit-subject/conventional-subject.ts";
import { mapSubjectRejectionToText } from "./subject-rejection-text.ts";

describe("mapSubjectRejectionToText", () => {
  it.each<{ readonly title: string; readonly rejection: SubjectRejection; readonly text: string }>([
    {
      title: "Keep versions out of the docs",
      rejection: { kind: "unshaped" },
      text: 'pull request title "Keep versions out of the docs" is not a conventional commit subject. A pull request title is its squash commit\'s subject on main, so it must read type(scope)!: description, with an optional lowercase scope, ! only for a breaking change, and type one of feat, fix, perf, revert, docs, refactor, test, build, ci, chore, style.',
    },
    {
      title: "feature: add a release script",
      rejection: { kind: "unknown-type", type: "feature" },
      text: 'pull request title "feature: add a release script" has the unknown type feature. A pull request title is its squash commit\'s subject on main, so it must read type(scope)!: description, with an optional lowercase scope, ! only for a breaking change, and type one of feat, fix, perf, revert, docs, refactor, test, build, ci, chore, style.',
    },
  ])("words $rejection.kind with the title and its data", ({ title, rejection, text }) => {
    const printed = mapSubjectRejectionToText({ title, rejection });

    expect(printed).toBe(text);
  });
});
