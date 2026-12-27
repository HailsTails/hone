import { describe, expect, it } from "vitest";

import {
  createMeasurementEntrySegments,
  createRunnerFolderSegments,
  createSharedPluginFolderSegments,
  FOLDERS_BETWEEN_INSTALL_ROOT_AND_ENTRY,
  INSTALL_ENGINES_SEGMENTS,
  installFormOf,
  createRunnerModuleSegments,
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
    const runner = { installRoot: "/install", engine: "oxlint" as const };

    const segments = createRunnerFolderSegments(runner);

    expect(segments).toEqual(["/install", "src", "infrastructure", "engines", "oxlint", "runner"]);
  });
});

describe("FOLDERS_BETWEEN_INSTALL_ROOT_AND_ENTRY", () => {
  it("counts src/ above a command or public entry and src/infrastructure/engines/<engine>/runner/ above a runner entry", () => {
    const folders = FOLDERS_BETWEEN_INSTALL_ROOT_AND_ENTRY;

    expect(folders).toEqual({ api: 1, command: 1, runner: 5 });
  });
});

describe("installFormOf", () => {
  it("is a package for built modules", () => {
    const form = installFormOf({ moduleExtension: ".js" });

    expect(form).toBe("package");
  });

  it("is a source checkout for modules run from source", () => {
    const form = installFormOf({ moduleExtension: ".ts" });

    expect(form).toBe("source");
  });
});

describe("createRunnerModuleSegments", () => {
  it("names the built runner module in a built install", () => {
    const segments = createRunnerModuleSegments({
      installRoot: "/install",
      engine: "eslint",
      moduleExtension: ".js",
    });

    expect(segments).toEqual([
      "/install",
      "src",
      "infrastructure",
      "engines",
      "eslint",
      "runner",
      "runner.js",
    ]);
  });

  it("names the source runner module in a source install", () => {
    const segments = createRunnerModuleSegments({
      installRoot: "/install",
      engine: "walker",
      moduleExtension: ".ts",
    });

    expect(segments).toEqual([
      "/install",
      "src",
      "infrastructure",
      "engines",
      "walker",
      "runner",
      "runner.ts",
    ]);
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
