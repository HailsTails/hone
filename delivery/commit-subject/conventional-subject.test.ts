import { describe, expect, it } from "vitest";

import { changeEntryOf, conventionalSubjectOf } from "./conventional-subject.ts";

describe("conventionalSubjectOf", () => {
  it("reads a type and a description", () => {
    const conventionalSubject = conventionalSubjectOf({ subject: "feat: add a release script" });

    expect(conventionalSubject).toEqual({
      outcome: "ok",
      value: {
        type: "feat",
        scope: undefined,
        compatibility: "compatible",
        description: "add a release script",
      },
    });
  });

  it("reads a scope and the breaking marker", () => {
    const conventionalSubject = conventionalSubjectOf({
      subject: "fix(eslint)!: rename the plugin namespace (#21)",
    });

    expect(conventionalSubject).toEqual({
      outcome: "ok",
      value: {
        type: "fix",
        scope: "eslint",
        compatibility: "breaking",
        description: "rename the plugin namespace (#21)",
      },
    });
  });

  it.each([
    "feat",
    "fix",
    "perf",
    "revert",
    "docs",
    "refactor",
    "test",
    "build",
    "ci",
    "chore",
    "style",
  ])("accepts the type %s", (type) => {
    const conventionalSubject = conventionalSubjectOf({ subject: `${type}: change something` });

    expect(conventionalSubject.outcome).toBe("ok");
  });

  it("refuses a type outside the list", () => {
    const conventionalSubject = conventionalSubjectOf({ subject: "feature: add a release script" });

    expect(conventionalSubject).toEqual({
      outcome: "failed",
      error: { kind: "unknown-type", type: "feature" },
    });
  });

  it.each([
    "Keep versions out of the docs (#20)",
    "Feat: add a release script",
    "feat:add a release script",
    "feat: ",
    "feat:  add a release script",
    "feat(): add a release script",
    "feat(Eslint): add a release script",
  ])("refuses %j, which is not shaped type(scope)!: description", (subject) => {
    const conventionalSubject = conventionalSubjectOf({ subject });

    expect(conventionalSubject).toEqual({
      outcome: "failed",
      error: { kind: "unshaped" },
    });
  });
});

describe("changeEntryOf", () => {
  it("reads a conventional subject from the message's first line", () => {
    const changeEntry = changeEntryOf({
      message: "docs: explain the policy\n\nThe body says more.",
    });

    expect(changeEntry).toEqual({
      kind: "conventional",
      subject: {
        type: "docs",
        scope: undefined,
        compatibility: "compatible",
        description: "explain the policy",
      },
    });
  });

  it.each(["BREAKING CHANGE: the flag is gone", "BREAKING-CHANGE: the flag is gone"])(
    "reads a %j footer as breaking",
    (footer) => {
      const changeEntry = changeEntryOf({
        message: `fix(cli): drop a flag (#40)\n\nWhy.\n\n${footer}`,
      });

      expect(changeEntry).toEqual({
        kind: "conventional",
        subject: {
          type: "fix",
          scope: "cli",
          compatibility: "breaking",
          description: "drop a flag (#40)",
        },
      });
    },
  );

  it("does not read the words in the subject or in running text as a footer", () => {
    const changeEntry = changeEntryOf({
      message: "fix: explain BREAKING CHANGE: footers\n\nA line about a BREAKING CHANGE: here.",
    });

    expect(changeEntry).toEqual({
      kind: "conventional",
      subject: {
        type: "fix",
        scope: undefined,
        compatibility: "compatible",
        description: "explain BREAKING CHANGE: footers",
      },
    });
  });

  it("keeps any other subject whole, as unclassified", () => {
    const changeEntry = changeEntryOf({ message: "Keep versions out of the docs (#20)\n\nBody." });

    expect(changeEntry).toEqual({
      kind: "unclassified",
      subject: "Keep versions out of the docs (#20)",
      compatibility: "compatible",
    });
  });

  it("marks an unclassified subject with a breaking footer as breaking", () => {
    const changeEntry = changeEntryOf({
      message: "Merge pull request #7 from a/branch\n\nBREAKING CHANGE: renamed a key",
    });

    expect(changeEntry).toEqual({
      kind: "unclassified",
      subject: "Merge pull request #7 from a/branch",
      compatibility: "breaking",
    });
  });
});
