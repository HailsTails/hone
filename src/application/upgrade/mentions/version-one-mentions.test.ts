import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import { mentionsInText, versionOneMentionsOf } from "./version-one-mentions.ts";

const CI = ".github/workflows/ci.yml";

describe("mentionsInText", () => {
  it("names each line that holds a version 1 file name, once, by its line number", () => {
    const ci = createRepoPath(CI);
    assert(ci.outcome === "ok");

    const mentions = mentionsInText({
      file: ci.value,
      text: "run: hone check\nrun: cat disciplines.json disciplines.eslint.mjs\nname: x\ncp discipline-exceptions/a.json .\n",
    });

    expect(mentions).toEqual([
      { file: CI, line: 2 },
      { file: CI, line: 4 },
    ]);
  });

  it("names every version 1 ESLint file, its declaration file included", () => {
    const ci = createRepoPath(CI);
    assert(ci.outcome === "ok");

    const mentions = mentionsInText({
      file: ci.value,
      text: "ignores: ['disciplines.eslint.d.mts']\nimport './disciplines.eslint.mjs'\n",
    });

    expect(mentions).toEqual([
      { file: CI, line: 1 },
      { file: CI, line: 2 },
    ]);
  });

  it("names the assessment page", () => {
    const ci = createRepoPath(CI);
    assert(ci.outcome === "ok");

    const mentions = mentionsInText({ file: ci.value, text: "see disciplines.assessment.md" });

    expect(mentions).toEqual([{ file: CI, line: 1 }]);
  });

  it("names nothing in a file holding a NUL character", () => {
    const ci = createRepoPath(CI);
    assert(ci.outcome === "ok");

    const mentions = mentionsInText({ file: ci.value, text: "disciplines.json\u0000" });

    expect(mentions).toEqual([]);
  });

  it("names nothing in a file that mentions only version 2 names", () => {
    const ci = createRepoPath(CI);
    assert(ci.outcome === "ok");

    const mentions = mentionsInText({
      file: ci.value,
      text: "hone.config.json\nhone-records\n",
    });

    expect(mentions).toEqual([]);
  });
});

describe("versionOneMentionsOf", () => {
  it("reads each tracked file, dot-folders included, drops a file the upgrade removed without reading it, and names a file it cannot read", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const disciplinesJson = createAbsoluteRoot("/repo/disciplines.json");
    assert(disciplinesJson.outcome === "ok");
    const tracked = everyOk({
      entries: [
        "package.json",
        ".claude/agents/reviewer.md",
        "disciplines.json",
        "vendor-sub",
      ] as const,
      resolve: createRepoPath,
    });
    assert(tracked.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: '{ "files": ["disciplines.json"] }' })
      .mockReturnValueOnce({ outcome: "ok", value: "reads disciplines.eslint.mjs" })
      .mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/repo/vendor-sub",
          detail: "EISDIR: illegal operation on a directory, read",
        },
      });
    const join = vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce("/repo/package.json")
      .mockReturnValueOnce("/repo/.claude/agents/reviewer.md")
      .mockReturnValueOnce("/repo/disciplines.json")
      .mockReturnValueOnce("/repo/vendor-sub");

    const mentions = versionOneMentionsOf({
      tracked: tracked.value,
      removed: [disciplinesJson.value],
      repoRoot: repoRoot.value,
      fileText: { read },
      path: { join },
    });

    expect(mentions).toEqual({
      mentions: [
        { file: "package.json", line: 1 },
        { file: ".claude/agents/reviewer.md", line: 1 },
      ],
      unread: [{ file: "vendor-sub", detail: "EISDIR: illegal operation on a directory, read" }],
    });
    expect(read.mock.calls).toEqual([
      [{ path: "/repo/package.json" }],
      [{ path: "/repo/.claude/agents/reviewer.md" }],
      [{ path: "/repo/vendor-sub" }],
    ]);
  });
});
