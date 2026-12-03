import { describe, expect, it } from "vitest";

import { createPathPort } from "../path-port.ts";
import {
  createMeasurementEntrySegments,
  createRunnerFolderSegments,
  createSharedPluginFolderSegments,
  INSTALL_ENGINES_SEGMENTS,
  installFormOf,
  installRootAboveEntry,
  runnerModuleSegmentsOf,
} from "./install-layout.ts";

describe("INSTALL_ENGINES_SEGMENTS", () => {
  it("is the engines folder under the install's infrastructure", () => {
    const segments = INSTALL_ENGINES_SEGMENTS;

    expect(segments).toEqual(["src", "infrastructure", "engines"]);
  });
});

describe("createSharedPluginFolderSegments", () => {
  it("locates a shared plugin without choosing an engine's folder", () => {
    const install = { installRoot: "/install" };

    const segments = createSharedPluginFolderSegments(install);

    expect(segments).toEqual([
      "/install",
      "src",
      "infrastructure",
      "engines",
      "protocol",
      "plugin-rules",
    ]);
  });
});

describe("createRunnerFolderSegments", () => {
  it("locates an engine's own bindings from the install", () => {
    const runner = { installRoot: "/install", mechanism: "oxlint" as const };

    const segments = createRunnerFolderSegments(runner);

    expect(segments).toEqual(["/install", "src", "infrastructure", "engines", "oxlint", "runner"]);
  });
});

const posixPath = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

const directoryOf = (path: string): string => posixPath.directoryOf({ path });

describe("installRootAboveEntry", () => {
  it("is the folder holding src/ for a command entry under src/", () => {
    expect(
      installRootAboveEntry({ entryFile: "/install/src/hone.js", entry: "command", directoryOf }),
    ).toBe("/install");
  });

  it("is the folder holding src/ for a public entry under src/", () => {
    expect(
      installRootAboveEntry({ entryFile: "/install/src/testing.js", entry: "api", directoryOf }),
    ).toBe("/install");
  });

  it("is the folder holding src/ for a runner entry under src/infrastructure/engines/<mechanism>/runner/", () => {
    expect(
      installRootAboveEntry({
        entryFile: "/install/src/infrastructure/engines/eslint/runner/runner.ts",
        entry: "runner",
        directoryOf,
      }),
    ).toBe("/install");
  });
});

describe("installFormOf", () => {
  it("is a package for built modules", () => {
    expect(installFormOf({ moduleExtension: ".js" })).toBe("package");
  });

  it("is a source checkout for modules run from source", () => {
    expect(installFormOf({ moduleExtension: ".ts" })).toBe("source");
  });
});

describe("runnerModuleSegmentsOf", () => {
  it("names the built runner module in a built install", () => {
    expect(
      runnerModuleSegmentsOf({
        installRoot: "/install",
        mechanism: "eslint",
        moduleExtension: ".js",
      }),
    ).toEqual(["/install", "src", "infrastructure", "engines", "eslint", "runner", "runner.js"]);
  });

  it("names the source runner module in a source install", () => {
    expect(
      runnerModuleSegmentsOf({
        installRoot: "/install",
        mechanism: "walker",
        moduleExtension: ".ts",
      }),
    ).toEqual(["/install", "src", "infrastructure", "engines", "walker", "runner", "runner.ts"]);
  });
});

describe("createMeasurementEntrySegments", () => {
  it("names the built measurement entry beside the built command", () => {
    const segments = createMeasurementEntrySegments({
      installRoot: "/install",
      moduleExtension: ".js",
    });

    expect(segments).toEqual(["/install", "src", "measure-engines.process.js"]);
  });

  it("names the source measurement entry beside the source command", () => {
    const segments = createMeasurementEntrySegments({
      installRoot: "/install",
      moduleExtension: ".ts",
    });

    expect(segments).toEqual(["/install", "src", "measure-engines.process.ts"]);
  });
});
