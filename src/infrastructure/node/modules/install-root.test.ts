import { describe, expect, it, vi } from "vitest";

import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { createPathPort } from "../path-port.ts";
import { mapEntryToInstallRoot } from "./install-root.ts";

describe("mapEntryToInstallRoot", () => {
  it("is the folder holding src/ above a command entry", () => {
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

    const installRoot = mapEntryToInstallRoot({
      path,
      moduleUrl: "file:///install/src/hone.js",
      entry: "command",
    });

    expect(installRoot).toEqual({ outcome: "ok", value: "/install" });
  });

  it("is the drive-rooted folder holding src/ above a Windows command entry", () => {
    const path = createPathPort({ flavour: "windows", workingDirectory: () => "C:\\" });

    const installRoot = mapEntryToInstallRoot({
      path,
      moduleUrl: "file:///C:/repo/packages/hone/src/hone.ts",
      entry: "command",
    });

    expect(installRoot).toEqual({ outcome: "ok", value: "C:\\repo\\packages\\hone" });
  });

  it("is the folder holding src/ above a public entry", () => {
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

    const installRoot = mapEntryToInstallRoot({
      path,
      moduleUrl: "file:///install/src/testing.js",
      entry: "api",
    });

    expect(installRoot).toEqual({ outcome: "ok", value: "/install" });
  });

  it("is the folder holding src/ above a runner entry under src/infrastructure/engines/<mechanism>/runner/", () => {
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

    const installRoot = mapEntryToInstallRoot({
      path,
      moduleUrl: "file:///install/src/infrastructure/engines/eslint/runner/runner.js",
      entry: "runner",
    });

    expect(installRoot).toEqual({ outcome: "ok", value: "/install" });
  });

  it("is the drive-rooted folder holding src/ above a Windows runner entry", () => {
    const path = createPathPort({ flavour: "windows", workingDirectory: () => "C:\\" });

    const installRoot = mapEntryToInstallRoot({
      path,
      moduleUrl: "file:///C:/repo/packages/hone/src/infrastructure/engines/walker/runner/runner.ts",
      entry: "runner",
    });

    expect(installRoot).toEqual({ outcome: "ok", value: "C:\\repo\\packages\\hone" });
  });

  it("is the bundled package's own folder above a built runner entry installed apart from the repository", () => {
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

    const installRoot = mapEntryToInstallRoot({
      path,
      moduleUrl:
        "file:///home/dev/.cache/hone-tools/node_modules/@hailstails/hone/src/infrastructure/engines/oxlint/runner/runner.js",
      entry: "runner",
    });

    expect(installRoot).toEqual({
      outcome: "ok",
      value: "/home/dev/.cache/hone-tools/node_modules/@hailstails/hone",
    });
  });

  it("is install-root-unresolvable with the URL when the module URL is not a file URL", () => {
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

    const installRoot = mapEntryToInstallRoot({
      path,
      moduleUrl: "https://example.invalid/src/hone.ts",
      entry: "command",
    });

    expect(installRoot).toEqual({
      outcome: "failed",
      error: {
        kind: "install-root-unresolvable",
        url: "https://example.invalid/src/hone.ts",
        detail: "the text is not a file: URL",
      },
    });
  });

  it("is install-root-unresolvable with the module URL when the folder above the entry resolves to no absolute path", () => {
    const posixPath = createPathPort({ flavour: "posix", workingDirectory: () => "/" });
    const path: PathPort = {
      ...posixPath,
      resolve: vi.fn<PathPort["resolve"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "working-directory-unusable", path: "/install" },
      }),
    };

    const installRoot = mapEntryToInstallRoot({
      path,
      moduleUrl: "file:///install/src/infrastructure/engines/walker/runner/runner.js",
      entry: "runner",
    });

    expect(installRoot).toEqual({
      outcome: "failed",
      error: {
        kind: "install-root-unresolvable",
        url: "file:///install/src/infrastructure/engines/walker/runner/runner.js",
        detail:
          "the install root, 5 folders above the entry file's own folder, is not an absolute path",
      },
    });
  });
});
