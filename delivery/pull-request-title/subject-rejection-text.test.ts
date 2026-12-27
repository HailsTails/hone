import { describe, expect, it } from "vitest";

import type { SubjectRejection } from "../commit-subject/conventional-subject.ts";
import { mapSubjectRejectionToText } from "./subject-rejection-text.ts";

describe("mapSubjectRejectionToText", () => {
  it.each<{
    readonly title: string;
    readonly rejection: SubjectRejection;
    readonly pattern: RegExp;
  }>([
    {
      title: "Keep versions out of the docs",
      rejection: { kind: "unshaped" },
      pattern: /"Keep versions out of the docs"/u,
    },
    {
      title: "Keep\u202Eversions",
      rejection: { kind: "unshaped" },
      pattern: /"Keep\\u202eversions"/u,
    },
    {
      title: "feature: add a release script",
      rejection: { kind: "unknown-type", type: "feature" },
      pattern: /"feature: add a release script".*\bfeature\b/u,
    },
  ])("puts the title and $rejection.kind's data in its line", ({ title, rejection, pattern }) => {
    const printed = mapSubjectRejectionToText({ title, rejection });

    expect(printed).toMatch(pattern);
  });
});
