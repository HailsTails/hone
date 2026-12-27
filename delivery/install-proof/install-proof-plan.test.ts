import { assert, describe, expect, it } from "vitest";

import {
  consumerSettingsOf,
  readInstalledVersion,
  judgeStep,
  mapOutputToPackagePages,
  mapUnavailablePeersToLines,
  readMinimumReleaseAge,
  readPackageManagerPin,
  packagedConsumerManifest,
  packagedScriptsOf,
  type StepExpectation,
  readToolchainPins,
} from "./install-proof-plan.ts";

declare global {
  interface ImportMeta {
    readonly glob: (
      patterns: readonly string[],
      options: {
        readonly base: string;
        readonly query: "?raw";
        readonly import: "default";
        readonly eager: true;
      },
    ) => Readonly<Record<string, string>>;
  }
}

const packageFiles = import.meta.glob(["../../package.json", "../../pnpm-workspace.yaml"], {
  base: "./",
  query: "?raw",
  import: "default",
  eager: true,
});

const FAILING: StepExpectation = {
  exitCode: 1,
  output: [
    { kind: "exact", text: "findings (1)" },
    {
      kind: "exact",
      text: "kept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;",
    },
    { kind: "exact", text: "symptoms (1)" },
    {
      kind: "prose",
      pattern:
        /^kept-symptom: \S.+ node_modules\/@hailstails\/hone\/rules\/typescript\/symptoms\/kept-symptom\.md$/u,
    },
    { kind: "exact", text: "verdict: fail" },
  ],
};

const SILENT: StepExpectation = { exitCode: 0, output: [] };

describe("mapUnavailablePeersToLines", () => {
  it("expects a check to name each peer, the version it found and the range ESLint's checks support", () => {
    const lines = mapUnavailablePeersToLines({
      peers: [
        {
          packageName: "eslint",
          peer: "optional",
          supported: "^9.39.5",
          found: { state: "installed", version: "8.57.1" },
        },
        {
          packageName: "@typescript-eslint/parser",
          peer: "optional",
          supported: "^8.58.0",
          found: { state: "installed", version: "7.18.0" },
        },
      ],
    });

    expect(lines).toEqual([
      {
        kind: "exact",
        text: expect.stringMatching(
          /^load failure: engine-failed eslint toolchain-unavailable eslint\b.* 8\.57\.1\b.* \^9\.39\.5\b.*@typescript-eslint\/parser\b.* 7\.18\.0\b.* \^8\.58\.0\b.*$/u,
        ),
      },
    ]);
  });

  it("refuses output that reports an installed peer where the proof expects a missing one", () => {
    const eslint = { packageName: "eslint", peer: "optional", supported: "^9.39.5" } as const;
    const missing = mapUnavailablePeersToLines({
      peers: [{ ...eslint, found: { state: "not-installed" } }],
    });
    const [installed] = mapUnavailablePeersToLines({
      peers: [{ ...eslint, found: { state: "installed", version: "9.39.5" } }],
    });

    assert.isDefined(installed);
    const expectation = { exitCode: 2, output: missing };
    const run = { outcome: "exited", exitCode: 2, output: `${installed.text}\n` } as const;

    const judged = judgeStep({ expectation, run });

    expect(judged.outcome).toBe("failed");
  });
});

describe("judgedStep", () => {
  it("passes on the expected exit and exactly the expected output", () => {
    const failingReport =
      "findings (1)\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nkept-symptom: Kept symptom. Recipe: Kept recipe. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail\n";

    const judged = judgeStep({
      expectation: FAILING,
      run: { outcome: "exited", exitCode: 1, output: failingReport },
    });

    expect(judged).toEqual({ outcome: "ok", value: null });
  });

  it("passes a prose line whatever its wording around the data its pattern names", () => {
    const judged = judgeStep({
      expectation: FAILING,
      run: {
        outcome: "exited",
        exitCode: 1,
        output:
          "findings (1)\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nkept-symptom: Reworded. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail\n",
      },
    });

    expect(judged).toEqual({ outcome: "ok", value: null });
  });

  it("fails on an exit mismatch, showing the expected and the captured output", () => {
    const run = { outcome: "exited", exitCode: 1, output: "" } as const;

    const judged = judgeStep({ expectation: SILENT, run });

    expect(judged).toEqual({
      outcome: "failed",
      error: { kind: "not-as-expected", expectation: SILENT, run },
    });
  });

  it.each([
    {
      change: "a finding line",
      output:
        "findings (1)\nkept-symptom#kept-check walker src/kept.ts:2:0 export const kept = 1;\nsymptoms (1)\nkept-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail\n",
    },
    {
      change: "a section header",
      output:
        "findings [1]\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nkept-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail\n",
    },
    {
      change: "an extra section",
      output: "excluded (1)\nvendor\nverdict: fail\n",
    },
    {
      change: "only the verdict line",
      output: "verdict: fail\n",
    },
    {
      change: "the page path a prose line names",
      output:
        "findings (1)\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nkept-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/other-symptom.md\nverdict: fail\n",
    },
    {
      change: "the symptom a prose line names",
      output:
        "findings (1)\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nother-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail\n",
    },
    {
      change: "a prose line with no wording",
      output:
        "findings (1)\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nkept-symptom:  Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail\n",
    },
    {
      change: "the final line feed",
      output:
        "findings (1)\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nkept-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail",
    },
  ])("fails when $change differs, even with the verdict kept", ({ output }) => {
    const run = { outcome: "exited", exitCode: 1, output } as const;

    const judged = judgeStep({ expectation: FAILING, run });

    expect(judged).toEqual({
      outcome: "failed",
      error: { kind: "not-as-expected", expectation: FAILING, run },
    });
  });

  it("fails an expectation of no output on any output", () => {
    const run = { outcome: "exited", exitCode: 0, output: "a written\n" } as const;

    const judged = judgeStep({ expectation: SILENT, run });

    expect(judged).toEqual({
      outcome: "failed",
      error: { kind: "not-as-expected", expectation: SILENT, run },
    });
  });

  it("fails a run that did not exit", () => {
    const run = {
      outcome: "not-exited",
      cause: {
        kind: "run-failed",
        failure: {
          kind: "launch-failed",
          parserText: { kind: "parser-text", parser: "node", text: "spawn ENOENT" },
          stdout: "",
          stderr: "",
        },
      },
    } as const;

    const judged = judgeStep({ expectation: SILENT, run });

    expect(judged).toEqual({
      outcome: "failed",
      error: { kind: "not-as-expected", expectation: SILENT, run },
    });
  });
});

describe("mapOutputToPackagePages", () => {
  it("names each installed package page a report links once, without its anchor", () => {
    const pages = mapOutputToPackagePages({
      output:
        "kept-symptom#kept-check walker src/kept.ts:1:0 symptom: kept-symptom (node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md) may indicate: kept form: kept (node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom/kept-check.md#kept) fix: Kept. (node_modules/@hailstails/hone/rules/typescript/recipes/first-recipe.md#kept, node_modules/@hailstails/hone/rules/typescript/recipes/second-recipe.md#kept)\nkept-symptom: Kept. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nother-symptom: Other. Read node_modules/@hailstails/hone/rules/typescript/symptoms/other-symptom.md\n",
    });

    expect(pages).toEqual([
      "node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md",
      "node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom/kept-check.md",
      "node_modules/@hailstails/hone/rules/typescript/recipes/first-recipe.md",
      "node_modules/@hailstails/hone/rules/typescript/recipes/second-recipe.md",
      "node_modules/@hailstails/hone/rules/typescript/symptoms/other-symptom.md",
    ]);
  });

  it("names no page for a report that links none", () => {
    const pages = mapOutputToPackagePages({ output: "verdict: pass\n" });

    expect(pages).toEqual([]);
  });
});

describe("readToolchainPins, over this package's own package.json read as a build-time raw module", () => {
  it("pins only typescript, at its floor, for a TypeScript floor consumer", () => {
    const developmentManifest = packageFiles["../../package.json"];
    assert.isDefined(developmentManifest);

    const toolchainPins = readToolchainPins({
      developmentManifest,
      toolchain: "typescript-floor",
    });

    expect(toolchainPins).toEqual({
      outcome: "ok",
      value: { typescript: "4.8.4" },
    });
  });

  it("pins every peer at the development version this package is built with for a current consumer", () => {
    const developmentManifest = packageFiles["../../package.json"];
    assert.isDefined(developmentManifest);

    const toolchainPins = readToolchainPins({
      developmentManifest,
      toolchain: "current",
    });

    expect(toolchainPins).toEqual({
      outcome: "ok",
      value: {
        typescript: "6.0.3",
        eslint: "10.15.0",
        "@typescript-eslint/parser": "8.73.0",
        "@typescript-eslint/eslint-plugin": "8.73.0",
      },
    });
  });

  it("pins TypeScript and typescript-eslint at their floors, ESLint at the latest 9, for an ESLint 9 consumer", () => {
    const developmentManifest = packageFiles["../../package.json"];
    assert.isDefined(developmentManifest);

    const toolchainPins = readToolchainPins({
      developmentManifest,
      toolchain: "eslint-9",
    });

    expect(toolchainPins).toEqual({
      outcome: "ok",
      value: {
        typescript: "4.8.4",
        eslint: "9.39.5",
        "@typescript-eslint/parser": "8.58.0",
        "@typescript-eslint/eslint-plugin": "8.58.0",
      },
    });
  });

  it("pins Oxlint and the typescript-eslint floor for an Oxlint floor consumer", () => {
    const developmentManifest = packageFiles["../../package.json"];
    assert.isDefined(developmentManifest);

    const toolchainPins = readToolchainPins({
      developmentManifest,
      toolchain: "oxlint-floor",
    });

    expect(toolchainPins).toEqual({
      outcome: "ok",
      value: {
        typescript: "4.8.4",
        eslint: "9.39.5",
        oxlint: "1.95.0",
        "@typescript-eslint/parser": "8.58.0",
        "@typescript-eslint/eslint-plugin": "8.58.0",
      },
    });
  });

  it("pins every peer and the jiti config loader at the development versions for a TypeScript config consumer", () => {
    const developmentManifest = packageFiles["../../package.json"];
    assert.isDefined(developmentManifest);

    const pins = readToolchainPins({
      developmentManifest,
      toolchain: "typescript-config",
    });

    expect(pins).toEqual({
      outcome: "ok",
      value: {
        typescript: "6.0.3",
        eslint: "10.15.0",
        "@typescript-eslint/parser": "8.73.0",
        "@typescript-eslint/eslint-plugin": "8.73.0",
        jiti: "2.7.0",
      },
    });
  });

  it("pins every peer but the typescript-eslint plugin at the development versions for a consumer without that plugin", () => {
    const developmentManifest = packageFiles["../../package.json"];
    assert.isDefined(developmentManifest);

    const pins = readToolchainPins({
      developmentManifest,
      toolchain: "without-typescript-eslint-plugin",
    });

    expect(pins).toEqual({
      outcome: "ok",
      value: { typescript: "6.0.3", eslint: "10.15.0", "@typescript-eslint/parser": "8.73.0" },
    });
  });

  it("fails naming a config loader with no development pin", () => {
    const pins = readToolchainPins({
      developmentManifest:
        '{ "peerDependencies": { "typescript": ">=4.8.4 <7.0.0", "eslint": "^10.15.0", "@typescript-eslint/parser": "^8.73.0", "@typescript-eslint/eslint-plugin": "^8.73.0" }, "devDependencies": { "typescript": "6.0.3", "eslint": "10.15.0", "@typescript-eslint/parser": "8.73.0", "@typescript-eslint/eslint-plugin": "8.73.0" } }',
      toolchain: "typescript-config",
    });

    expect(pins).toEqual({
      outcome: "failed",
      error: { kind: "loader-pin-missing", loader: "jiti" },
    });
  });

  it("fails naming each pin section it cannot read", () => {
    const pins = readToolchainPins({
      developmentManifest: '{ "peerDependencies": [], "devDependencies": 1 }',
      toolchain: "typescript-floor",
    });

    expect(pins).toEqual({
      outcome: "failed",
      error: { kind: "pin-sections-unread", fields: ["peerDependencies", "devDependencies"] },
    });
  });

  it("fails on a manifest that is not JSON", () => {
    const pins = readToolchainPins({ developmentManifest: "{", toolchain: "typescript-floor" });

    expect(pins.outcome).toBe("failed");
  });

  it("fails naming a peer whose floor has no development pin", () => {
    const toolchainPins = readToolchainPins({
      developmentManifest:
        '{ "peerDependencies": { "typescript": ">=4.8.4 <7.0.0" }, "devDependencies": {} }',
      toolchain: "typescript-floor",
    });

    expect(toolchainPins).toEqual({
      outcome: "failed",
      error: { kind: "peer-pin-missing", peer: "typescript", pinName: "typescript-floor" },
    });
  });

  it("fails when a floor pin aliases a different package than the peer it stands for", () => {
    const toolchainPins = readToolchainPins({
      developmentManifest:
        '{ "peerDependencies": { "typescript": ">=4.8.4 <7.0.0" }, "devDependencies": { "typescript-floor": "npm:typescript-legacy@4.8.4" } }',
      toolchain: "typescript-floor",
    });

    expect(toolchainPins).toEqual({
      outcome: "failed",
      error: {
        kind: "pin-not-an-alias",
        peer: "typescript",
        pin: "npm:typescript-legacy@4.8.4",
        pinName: "typescript-floor",
      },
    });
  });

  it("fails when a pinned package is not a declared peer", () => {
    const toolchainPins = readToolchainPins({
      developmentManifest:
        '{ "peerDependencies": {}, "devDependencies": { "typescript-floor": "npm:typescript@4.8.4" } }',
      toolchain: "typescript-floor",
    });

    expect(toolchainPins).toEqual({
      outcome: "failed",
      error: { kind: "peer-undeclared", peer: "typescript" },
    });
  });
});

describe("the proof cases", () => {
  it("name a packaged consumer's scripts after the command and its subcommands", () => {
    const packagedScripts = packagedScriptsOf({
      identity: {
        name: "Core",
        packageName: "core-package",
        command: "core",
        ownRuleSet: "core",
        reservedEslintNamespace: "core-package",
        description: "Core.",
        repository: "https://github.com/example/core",
        unrelatedNpmPackage: "core",
      },
    });

    expect(packagedScripts).toEqual({
      check: "core:check",
      project: "core:project",
      upgrade: "core:upgrade",
    });
  });
  it("give a packaged consumer the pnpm release it installs with, scripts for check, project and upgrade on the repository root, and its development dependencies at the given pins", () => {
    const manifest = packagedConsumerManifest({
      identity: {
        name: "Core",
        packageName: "core-package",
        command: "core",
        ownRuleSet: "core",
        reservedEslintNamespace: "core-package",
        description: "Core.",
        repository: "https://github.com/example/core",
        unrelatedNpmPackage: "core",
      },
      devDependencies: { typescript: "4.8.4" },
      packageManager: "pnpm@10.34.9",
    });

    expect(manifest).toBe(
      '{\n  "private": true,\n  "type": "commonjs",\n  "packageManager": "pnpm@10.34.9",\n  "scripts": {\n    "core:check": "core check --repo .",\n    "core:project": "core project --repo .",\n    "core:upgrade": "core upgrade --repo ."\n  },\n  "devDependencies": {\n    "typescript": "4.8.4"\n  }\n}\n',
    );
  });
});

describe("the pnpm a consumer installs with", () => {
  it("is the exact pnpm release this package pins", () => {
    const developmentManifest = packageFiles["../../package.json"];
    assert.isDefined(developmentManifest);

    const packageManagerPin = readPackageManagerPin({
      developmentManifest,
    });

    expect(packageManagerPin).toEqual({
      outcome: "ok",
      value:
        "pnpm@10.34.9+sha512.f49b5a8ea0fdedb44bb3c0c1d6575092a53c2950d95b7ad15df11f17974877a2de3a01c07e934e9b28ce716e51c09a94962c7306d09be2e1e4b18a8c8762fd32",
    });
  });

  it("fails naming a manifest that pins no package manager, and carries the parser's text for one that isn't JSON", () => {
    const refusedPins = [
      readPackageManagerPin({ developmentManifest: "{}" }),
      readPackageManagerPin({ developmentManifest: "{" }),
    ];

    expect(refusedPins).toEqual([
      {
        outcome: "failed",
        error: { kind: "package-manager-unpinned", key: "packageManager" },
      },
      {
        outcome: "failed",
        error: { kind: "parser-text", parser: "json", text: expect.any(String) },
      },
    ]);
  });

  it("waits the release age this repository's own pnpm settings set", () => {
    const workspaceSettings = packageFiles["../../pnpm-workspace.yaml"];
    assert.isDefined(workspaceSettings);

    const minimumReleaseAge = readMinimumReleaseAge({
      workspaceSettings,
    });

    expect(minimumReleaseAge).toEqual({ outcome: "ok", value: 4320 });
  });

  it("fails naming pnpm settings that set no release age", () => {
    const minimumReleaseAge = readMinimumReleaseAge({
      workspaceSettings: "ignoredBuiltDependencies:\n  - esbuild\n",
    });

    expect(minimumReleaseAge).toEqual({
      outcome: "failed",
      error: { kind: "release-age-unset", key: "minimumReleaseAge" },
    });
  });

  it("gives a consumer the release age, and Node options turning type stripping off when its case runs without it", () => {
    const consumerSettings = [
      consumerSettingsOf({ minimumReleaseAge: 4320, typeStripping: "disabled" }),
      consumerSettingsOf({ minimumReleaseAge: 4320, typeStripping: "enabled" }),
    ];

    expect(consumerSettings).toEqual([
      "minimum-release-age=4320\nnode-options=--no-experimental-strip-types\n",
      "minimum-release-age=4320\n",
    ]);
  });
});

describe("readInstalledVersion", () => {
  it("reads the version an installed package's manifest names", () => {
    const installedVersion = readInstalledVersion({
      manifestText: '{ "name": "zod", "version": "4.4.3" }',
    });

    expect(installedVersion).toEqual({
      outcome: "ok",
      value: "4.4.3",
    });
  });

  it("fails naming a manifest that names no version", () => {
    const refusedVersions = [
      readInstalledVersion({ manifestText: '{ "name": "zod" }' }),
      readInstalledVersion({ manifestText: "{" }),
    ];

    expect(refusedVersions).toEqual([
      {
        outcome: "failed",
        error: { kind: "version-unnamed", key: "version" },
      },
      {
        outcome: "failed",
        error: { kind: "parser-text", parser: "json", text: expect.any(String) },
      },
    ]);
  });
});
