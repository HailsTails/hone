import { describe, expect, it } from "vitest";

import { mapGitFailedDetailToFields } from "./git-failed-fields.ts";

describe("mapGitFailedDetailToFields", () => {
  it("names git's command and gives its words whole", () => {
    const fields = mapGitFailedDetailToFields({
      detail: {
        kind: "git-failed",
        command: "git ls-files",
        fault: {
          kind: "parser-text",
          parser: "git",
          text: "fatal: not a git repository\nhint: run git init",
        },
      },
    });

    expect(fields).toEqual(["git ls-files: fatal: not a git repository\nhint: run git init"]);
  });

  it("names the pushed ref that is not checked out", () => {
    const [line] = mapGitFailedDetailToFields({
      detail: { kind: "pushed-ref-not-checked-out", ref: "refs/heads/release" },
    });

    expect(line).toContain(" refs/heads/release ");
  });

  it("names the tracked file Git assumes is unchanged", () => {
    const [line] = mapGitFailedDetailToFields({
      detail: { kind: "tracked-file-assumed-unchanged", file: "src/a b.ts" },
    });

    expect(line).toContain('"src/a b.ts"');
  });

  it("names the tracked file Git skips", () => {
    const [line] = mapGitFailedDetailToFields({
      detail: { kind: "tracked-file-skipped", file: "src/c d.ts" },
    });

    expect(line).toContain('"src/c d.ts"');
  });
});
