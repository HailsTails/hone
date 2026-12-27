import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import { readSettingsAbsentFailure } from "./settings-absent.ts";

describe("readSettingsAbsentFailure", () => {
  it("asks for an upgrade when version 1's settings file is at the repository root", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const join = vi.fn<PathPort["join"]>().mockReturnValue("/repo/disciplines.json");

    const failure = readSettingsAbsentFailure({
      fileText: { exists },
      path: { join },
      repoRoot: repoRoot.value,
    });

    expect({ failure, joined: join.mock.calls, asked: exists.mock.calls }).toEqual({
      failure: {
        context: "settings",
        failure: { kind: "upgrade-needed", path: "disciplines.json", outdated: "version-one-file" },
      },
      joined: [[{ segments: ["/repo", "disciplines.json"] }]],
      asked: [[{ path: "/repo/disciplines.json" }]],
    });
  });

  it("names the repository as holding no settings when version 1's settings file is absent", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("absent");
    const join = vi.fn<PathPort["join"]>().mockReturnValue("/repo/disciplines.json");

    const failure = readSettingsAbsentFailure({
      fileText: { exists },
      path: { join },
      repoRoot: repoRoot.value,
    });

    expect(failure).toEqual({
      context: "settings",
      failure: { kind: "config-absent", repo: "/repo" },
    });
  });
});
