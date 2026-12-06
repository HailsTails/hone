import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { misnamedLine } from "./misnamed-lines.ts";

const FILE = "src/a.ts";

describe("misnamedLine", () => {
  it("gives the file and line, the kind, the rule id the disable names, the version 2 id to write and the comment", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const line = misnamedLine({
      misnamed: {
        kind: "version-1-id",
        ruleId: "hone/no-class-authoring",
        file: filePath.value,
        line: 2,
        text: "// eslint-disable-next-line hone/no-class-authoring",
        replacedBy: ["hone/authored-class-or-this#class-keyword"],
      },
    });

    expect(line).toBe(
      "src/a.ts:2 version-1-id hone/no-class-authoring write hone/authored-class-or-this#class-keyword // eslint-disable-next-line hone/no-class-authoring",
    );
  });

  it("gives each version 2 id to write when a version 1 id is several checks", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const line = misnamedLine({
      misnamed: {
        kind: "version-1-id",
        ruleId: "hone/no-class-authoring",
        file: filePath.value,
        line: 2,
        text: "// eslint-disable-next-line hone/no-class-authoring",
        replacedBy: ["hone/a#first", "hone/a#second"],
      },
    });

    expect(line).toBe(
      "src/a.ts:2 version-1-id hone/no-class-authoring write each of hone/a#first, hone/a#second // eslint-disable-next-line hone/no-class-authoring",
    );
  });

  it("keeps a block comment that spans lines on one line", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const line = misnamedLine({
      misnamed: {
        kind: "names-no-check",
        ruleId: "hone/untyped-value#no-such-check",
        file: filePath.value,
        line: 5,
        text: "/* eslint-disable\nhone/untyped-value#no-such-check */",
      },
    });

    expect(line).toBe(
      "src/a.ts:5 names-no-check hone/untyped-value#no-such-check /* eslint-disable\\nhone/untyped-value#no-such-check */",
    );
  });
});
