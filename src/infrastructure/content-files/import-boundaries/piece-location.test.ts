import { describe, expect, it } from "vitest";

import { mapFileToNamedPieceLocations } from "./piece-location.ts";

const INSTALL_ROOT = "packages/hone";
const TEAM_ROOT = "tools/acme";

describe("mapFileToNamedPieceLocations", () => {
  it.each([
    {
      file: "packages/hone/src/infrastructure/engines/walker/scratch-file/scratch-files/a.ts",
      installRoot: "packages/hone",
    },
    {
      file: "src/infrastructure/engines/walker/scratch-file/scratch-files/a.ts",
      installRoot: ".",
    },
    {
      file: "./src/infrastructure/engines/walker/scratch-file/scratch-files/a.ts",
      installRoot: "./",
    },
  ])("places an install's piece when the install sits at $installRoot", ({ file, installRoot }) => {
    const located = mapFileToNamedPieceLocations({ file, ruleSetRoot: installRoot, installRoot });

    expect(located).toEqual({
      outcome: "ok",
      value: [
        {
          file,
          ruleSetRoot: installRoot,
          engine: "walker",
          ownFolders: [
            [
              installRoot,
              "src",
              "infrastructure",
              "engines",
              "walker",
              "scratch-file",
              "scratch-files",
            ],
          ],
        },
      ],
    });
  });

  it("lists a team's piece file under its engines folder with its engine, symptom and check", () => {
    const located = mapFileToNamedPieceLocations({
      file: "tools/acme/engines/walker/scratch-file/scratch-files/scratch-files.ts",
      ruleSetRoot: TEAM_ROOT,
      installRoot: INSTALL_ROOT,
    });

    expect(located).toEqual({
      outcome: "ok",
      value: [
        {
          file: "tools/acme/engines/walker/scratch-file/scratch-files/scratch-files.ts",
          ruleSetRoot: "tools/acme",
          engine: "walker",
          ownFolders: [["tools/acme", "engines", "walker", "scratch-file", "scratch-files"]],
        },
      ],
    });
  });

  it.each([
    {
      file: "tools/acme/engines/walker/Scratch_File/scratch-files/scratch-files.ts",
      folder: "walker/Scratch_File/scratch-files",
    },
    {
      file: "tools/acme/engines/walker/scratch-file/scratch-files.ts",
      folder: "walker/scratch-file",
    },
  ])(
    "refuses $file under a team's engines folder, which sits in no symptom and check folder",
    ({ file, folder }) => {
      const located = mapFileToNamedPieceLocations({
        file,
        ruleSetRoot: TEAM_ROOT,
        installRoot: INSTALL_ROOT,
      });

      expect(located).toEqual({
        outcome: "failed",
        error: { kind: "not-a-piece-folder", file, folder },
      });
    },
  );

  it.each([
    {
      file: "tools/acme/engines/biome/scratch-file/scratch-files/scratch-files.ts",
      ruleSetRoot: TEAM_ROOT,
    },
    {
      file: "packages/hone/src/infrastructure/engines/biome/scratch-file/scratch-files.ts",
      ruleSetRoot: INSTALL_ROOT,
    },
    {
      file: "packages/hone/src/infrastructure/engines/biome/scratch-file/scratch-files/a.ts",
      ruleSetRoot: INSTALL_ROOT,
    },
  ])("refuses an unknown engine in $file", ({ file, ruleSetRoot }) => {
    const located = mapFileToNamedPieceLocations({ file, ruleSetRoot, installRoot: INSTALL_ROOT });

    expect(located).toEqual({
      outcome: "failed",
      error: { kind: "unknown-engine", file, engine: "biome" },
    });
  });

  it("does not list a piece's file in another folder as long as the team's", () => {
    const located = mapFileToNamedPieceLocations({
      file: "tools/beta/engines/walker/scratch-file/scratch-files/scratch-files.ts",
      ruleSetRoot: TEAM_ROOT,
      installRoot: INSTALL_ROOT,
    });

    expect(located).toEqual({ outcome: "ok", value: [] });
  });

  it.each([
    "packages/hone/src/infrastructure/engines/protocol/checks/checks-runner.ts",
    "packages/hone/src/infrastructure/engines/package-scripts/package-script-scanner.ts",
    "packages/hone/src/infrastructure/engines/walker/runner/runner.ts",
    "packages/hone/src/infrastructure/engines/eslint/eslint-config-lookup.ts",
    "packages/hone/src/infrastructure/engines/walker/scratch-file/scratch-files/piece.test.ts",
    "packages/hone/src/infrastructure/engines/walker/scratch-file/scratch-files/README.md",
    "packages/hone/src/domain/a.ts",
  ])("does not list %s, which is no piece's file", (file) => {
    const located = mapFileToNamedPieceLocations({
      file,
      ruleSetRoot: INSTALL_ROOT,
      installRoot: INSTALL_ROOT,
    });

    expect(located).toEqual({ outcome: "ok", value: [] });
  });

  it("refuses an install's folder that is no symptom and check", () => {
    const file = "packages/hone/src/infrastructure/engines/walker/CD-14/class-syntax.ts";

    const located = mapFileToNamedPieceLocations({
      file,
      ruleSetRoot: INSTALL_ROOT,
      installRoot: INSTALL_ROOT,
    });

    expect(located).toEqual({
      outcome: "failed",
      error: { kind: "not-a-piece-folder", file, folder: "walker/CD-14" },
    });
  });
});
