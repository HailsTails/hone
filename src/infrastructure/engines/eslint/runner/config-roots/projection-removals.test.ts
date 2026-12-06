import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { findLeftOverProjectionFiles } from "./projection-removals.ts";

describe("findLeftOverProjectionFiles", () => {
  it("probes only outputs of the other kind at the selected roots", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = everyOk({
      entries: ["hone.eslint.ts", "web", "web/hone.eslint.ts"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [honeEslint, webPath, webHoneEslint] = paths.value;
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const join = vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce("/repo/hone.eslint.mjs")
      .mockReturnValueOnce("/repo/hone.eslint.d.mts")
      .mockReturnValueOnce("/repo/web/hone.eslint.mjs")
      .mockReturnValueOnce("/repo/web/hone.eslint.d.mts");

    const files = findLeftOverProjectionFiles({
      repoRoot: repoRoot.value,
      projectionKind: "ts",
      fileText: { exists },
      path: { join },
      slices: {
        root: { directory: undefined, file: honeEslint },
        packages: [{ directory: webPath, file: webHoneEslint }],
      },
    });

    expect({ files, probed: exists.mock.calls }).toEqual({
      files: [
        "hone.eslint.mjs",
        "hone.eslint.d.mts",
        "web/hone.eslint.mjs",
        "web/hone.eslint.d.mts",
      ],
      probed: [
        [{ path: "/repo/hone.eslint.mjs" }],
        [{ path: "/repo/hone.eslint.d.mts" }],
        [{ path: "/repo/web/hone.eslint.mjs" }],
        [{ path: "/repo/web/hone.eslint.d.mts" }],
      ],
    });
  });

  it("selects the TypeScript file when projecting mjs", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const honeEslint = createRepoPath("hone.eslint.mjs");
    assert(honeEslint.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const join = vi.fn<PathPort["join"]>().mockReturnValue("/repo/hone.eslint.ts");

    const files = findLeftOverProjectionFiles({
      repoRoot: repoRoot.value,
      projectionKind: "mjs",
      fileText: { exists },
      path: { join },
      slices: { root: { directory: undefined, file: honeEslint.value }, packages: [] },
    });

    expect({ files, joined: join.mock.calls }).toEqual({
      files: ["hone.eslint.ts"],
      joined: [[{ segments: ["/repo", "hone.eslint.ts"] }]],
    });
  });
});
