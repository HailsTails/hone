import { describe, expect, it } from "vitest";

import { mapGitFailedDetailToFields } from "./git-failed-fields.ts";

describe("mapGitFailedDetailToFields", () => {
  it("gives words that no typed case carries yet as they are", () => {
    const fields = mapGitFailedDetailToFields({
      detail: { kind: "unconverted", text: "git ls-files: not a git repository" },
    });

    expect(fields).toEqual(["git ls-files: not a git repository"]);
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

  it.each(["tracked-file-assumed-unchanged", "tracked-file-skipped"] as const)(
    "prints a byte of a %s file's name that was not UTF-8 as \\x and its hex",
    (kind) => {
      const [line] = mapGitFailedDetailToFields({ detail: { kind, file: "src/z\uDCFF.ts" } });

      expect(line).toContain('"src/z\\xff.ts"');
    },
  );

  it("names a tracked file whose name Hone can't hold, printing a byte that was not UTF-8 as \\x and its hex", () => {
    const [line] = mapGitFailedDetailToFields({
      detail: { kind: "tracked-name-unheld", name: "src/z\uDCFF.ts" },
    });

    expect(line).toContain('"src/z\\xff.ts"');
  });
});
