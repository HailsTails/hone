import { describe, expect, it } from "vitest";

import {
  consumerSettingsOf,
  installedVersionOf,
  judgedStep,
  mapOutputToPackagePages,
  minimumReleaseAgeOf,
  packageManagerPinOf,
  packagedConsumerManifest,
  packagedScriptsOf,
  type StepExpectation,
  toolchainPinsOf,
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
      kind: "page-prose",
      opens: "kept-symptom: ",
      closes: " Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md",
    },
    { kind: "exact", text: "verdict: fail" },
  ],
};

const SILENT: StepExpectation = { exitCode: 0, output: [] };

describe("judgedStep", () => {
  it("passes on the expected exit and exactly the expected output", () => {
    const judged = judgedStep({
      label: "audit check",
      expectation: FAILING,
      run: {
        outcome: "exited",
        exitCode: 1,
        output:
          "findings (1)\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nkept-symptom: Kept symptom. Recipe: Kept recipe. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail\n",
      },
    });

    expect(judged).toEqual({
      outcome: "ok",
      value: "ok: audit check -> exit 1, output exactly as expected",
    });
  });

  it("passes a page-prose line whatever the page's wording between its opening and its closing", () => {
    const judged = judgedStep({
      label: "audit check",
      expectation: FAILING,
      run: {
        outcome: "exited",
        exitCode: 1,
        output:
          "findings (1)\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nkept-symptom: Reworded. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail\n",
      },
    });

    expect(judged).toEqual({
      outcome: "ok",
      value: "ok: audit check -> exit 1, output exactly as expected",
    });
  });

  it("fails on an exit mismatch, showing the expected and the captured output", () => {
    const judged = judgedStep({
      label: "audit check",
      expectation: SILENT,
      run: { outcome: "exited", exitCode: 1, output: "" },
    });

    expect(judged).toEqual({
      outcome: "failed",
      error: 'FAIL: audit check: expected exit 0 and output "", got exit 1 and output ""',
    });
  });

  it.each([
    {
      change: "a finding line",
      output:
        "findings (1)\nkept-symptom#kept-check walker src/kept.ts:2:0 export const kept = 1;\nsymptoms (1)\nkept-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail\n",
      error:
        'FAIL: audit check: expected exit 1 and output "findings (1)\\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\\nsymptoms (1)\\nkept-symptom: … Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\\nverdict: fail\\n", got exit 1 and output "findings (1)\\nkept-symptom#kept-check walker src/kept.ts:2:0 export const kept = 1;\\nsymptoms (1)\\nkept-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\\nverdict: fail\\n"',
    },
    {
      change: "a section header",
      output:
        "findings [1]\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nkept-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail\n",
      error:
        'FAIL: audit check: expected exit 1 and output "findings (1)\\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\\nsymptoms (1)\\nkept-symptom: … Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\\nverdict: fail\\n", got exit 1 and output "findings [1]\\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\\nsymptoms (1)\\nkept-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\\nverdict: fail\\n"',
    },
    {
      change: "an extra section",
      output: "excluded (1)\nvendor\nverdict: fail\n",
      error:
        'FAIL: audit check: expected exit 1 and output "findings (1)\\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\\nsymptoms (1)\\nkept-symptom: … Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\\nverdict: fail\\n", got exit 1 and output "excluded (1)\\nvendor\\nverdict: fail\\n"',
    },
    {
      change: "only the verdict line",
      output: "verdict: fail\n",
      error:
        'FAIL: audit check: expected exit 1 and output "findings (1)\\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\\nsymptoms (1)\\nkept-symptom: … Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\\nverdict: fail\\n", got exit 1 and output "verdict: fail\\n"',
    },
    {
      change: "the page path a page-prose line closes on",
      output:
        "findings (1)\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nkept-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/other-symptom.md\nverdict: fail\n",
      error:
        'FAIL: audit check: expected exit 1 and output "findings (1)\\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\\nsymptoms (1)\\nkept-symptom: … Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\\nverdict: fail\\n", got exit 1 and output "findings (1)\\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\\nsymptoms (1)\\nkept-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/other-symptom.md\\nverdict: fail\\n"',
    },
    {
      change: "the opening of a page-prose line",
      output:
        "findings (1)\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nother-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail\n",
      error:
        'FAIL: audit check: expected exit 1 and output "findings (1)\\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\\nsymptoms (1)\\nkept-symptom: … Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\\nverdict: fail\\n", got exit 1 and output "findings (1)\\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\\nsymptoms (1)\\nother-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\\nverdict: fail\\n"',
    },
    {
      change: "a page-prose line with no page wording",
      output:
        "findings (1)\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nkept-symptom:  Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail\n",
      error:
        'FAIL: audit check: expected exit 1 and output "findings (1)\\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\\nsymptoms (1)\\nkept-symptom: … Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\\nverdict: fail\\n", got exit 1 and output "findings (1)\\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\\nsymptoms (1)\\nkept-symptom:  Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\\nverdict: fail\\n"',
    },
    {
      change: "the final line feed",
      output:
        "findings (1)\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nkept-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail",
      error:
        'FAIL: audit check: expected exit 1 and output "findings (1)\\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\\nsymptoms (1)\\nkept-symptom: … Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\\nverdict: fail\\n", got exit 1 and output "findings (1)\\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\\nsymptoms (1)\\nkept-symptom: Kept symptom. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\\nverdict: fail"',
    },
  ])("fails when $change differs, even with the verdict kept", ({ output, error }) => {
    const judged = judgedStep({
      label: "audit check",
      expectation: FAILING,
      run: { outcome: "exited", exitCode: 1, output },
    });

    expect(judged).toEqual({ outcome: "failed", error });
  });

  it("fails an expectation of no output on any output", () => {
    const judged = judgedStep({
      label: "audit project",
      expectation: SILENT,
      run: { outcome: "exited", exitCode: 0, output: "a written\n" },
    });

    expect(judged).toEqual({
      outcome: "failed",
      error:
        'FAIL: audit project: expected exit 0 and output "", got exit 0 and output "a written\\n"',
    });
  });

  it("fails a run that did not exit", () => {
    const judged = judgedStep({
      label: "audit project",
      expectation: SILENT,
      run: { outcome: "not-exited", detail: "spawn ENOENT" },
    });

    expect(judged).toEqual({
      outcome: "failed",
      error:
        'FAIL: audit project: expected exit 0 and output "", but it did not exit: spawn ENOENT',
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

describe("toolchainPinsOf, over this package's own package.json read as a build-time raw module", () => {
  it("pins only typescript, at its floor, for a TypeScript floor consumer", () => {
    const toolchainPins = toolchainPinsOf({
      developmentManifest: packageFiles["../../package.json"],
      toolchain: "typescript-floor",
    });

    expect(toolchainPins).toEqual({
      outcome: "ok",
      value: { typescript: "4.8.4" },
    });
  });

  it("pins every peer at the development version this package is built with for a current consumer", () => {
    const toolchainPins = toolchainPinsOf({
      developmentManifest: packageFiles["../../package.json"],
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
    const toolchainPins = toolchainPinsOf({
      developmentManifest: packageFiles["../../package.json"],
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
    const toolchainPins = toolchainPinsOf({
      developmentManifest: packageFiles["../../package.json"],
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
    const pins = toolchainPinsOf({
      developmentManifest: packageFiles["../../package.json"],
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
    const pins = toolchainPinsOf({
      developmentManifest: packageFiles["../../package.json"],
      toolchain: "without-typescript-eslint-plugin",
    });

    expect(pins).toEqual({
      outcome: "ok",
      value: { typescript: "6.0.3", eslint: "10.15.0", "@typescript-eslint/parser": "8.73.0" },
    });
  });

  it("fails naming a config loader with no development pin", () => {
    const pins = toolchainPinsOf({
      developmentManifest:
        '{ "peerDependencies": { "typescript": ">=4.8.4 <7.0.0", "eslint": "^10.15.0", "@typescript-eslint/parser": "^8.73.0", "@typescript-eslint/eslint-plugin": "^8.73.0" }, "devDependencies": { "typescript": "6.0.3", "eslint": "10.15.0", "@typescript-eslint/parser": "8.73.0", "@typescript-eslint/eslint-plugin": "8.73.0" } }',
      toolchain: "typescript-config",
    });

    expect(pins).toEqual({
      outcome: "failed",
      error: {
        kind: "manifest-invalid",
        detail: "no development pin for the config loader jiti",
      },
    });
  });

  it("fails on a manifest that is not JSON", () => {
    const pins = toolchainPinsOf({ developmentManifest: "{", toolchain: "typescript-floor" });

    expect(pins.outcome).toBe("failed");
  });

  it("fails naming a peer whose floor has no development pin", () => {
    const toolchainPins = toolchainPinsOf({
      developmentManifest:
        '{ "peerDependencies": { "typescript": ">=4.8.4 <7.0.0" }, "devDependencies": {} }',
      toolchain: "typescript-floor",
    });

    expect(toolchainPins).toEqual({
      outcome: "failed",
      error: {
        kind: "manifest-invalid",
        detail: "no development pin typescript-floor for the peer typescript",
      },
    });
  });

  it("fails when a floor pin aliases a different package than the peer it stands for", () => {
    const toolchainPins = toolchainPinsOf({
      developmentManifest:
        '{ "peerDependencies": { "typescript": ">=4.8.4 <7.0.0" }, "devDependencies": { "typescript-floor": "npm:typescript-legacy@4.8.4" } }',
      toolchain: "typescript-floor",
    });

    expect(toolchainPins).toEqual({
      outcome: "failed",
      error: {
        kind: "manifest-invalid",
        detail:
          "the development pin typescript-floor is npm:typescript-legacy@4.8.4, not an alias of typescript",
      },
    });
  });

  it("fails when a pinned package is not a declared peer", () => {
    const toolchainPins = toolchainPinsOf({
      developmentManifest:
        '{ "peerDependencies": {}, "devDependencies": { "typescript-floor": "npm:typescript@4.8.4" } }',
      toolchain: "typescript-floor",
    });

    expect(toolchainPins).toEqual({
      outcome: "failed",
      error: { kind: "manifest-invalid", detail: "typescript is not a declared peer" },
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
    const packageManagerPin = packageManagerPinOf({
      developmentManifest: packageFiles["../../package.json"],
    });

    expect(packageManagerPin).toEqual({
      outcome: "ok",
      value:
        "pnpm@10.34.9+sha512.f49b5a8ea0fdedb44bb3c0c1d6575092a53c2950d95b7ad15df11f17974877a2de3a01c07e934e9b28ce716e51c09a94962c7306d09be2e1e4b18a8c8762fd32",
    });
  });

  it("fails naming a manifest that pins no package manager", () => {
    const packageManagerPin = packageManagerPinOf({ developmentManifest: "{}" });

    expect(packageManagerPin).toEqual({
      outcome: "failed",
      error: {
        kind: "manifest-invalid",
        detail: "the package pins no packageManager for a consumer to install with",
      },
    });
  });

  it("waits the release age this repository's own pnpm settings set", () => {
    const minimumReleaseAge = minimumReleaseAgeOf({
      workspaceSettings: packageFiles["../../pnpm-workspace.yaml"],
    });

    expect(minimumReleaseAge).toEqual({ outcome: "ok", value: 4320 });
  });

  it("fails naming pnpm settings that set no release age", () => {
    const minimumReleaseAge = minimumReleaseAgeOf({
      workspaceSettings: "ignoredBuiltDependencies:\n  - esbuild\n",
    });

    expect(minimumReleaseAge).toEqual({
      outcome: "failed",
      error: {
        kind: "manifest-invalid",
        detail: "pnpm-workspace.yaml sets no minimumReleaseAge for a consumer to install under",
      },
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

describe("installedVersionOf", () => {
  it("reads the version an installed package's manifest names", () => {
    const installedVersion = installedVersionOf({
      manifestText: '{ "name": "zod", "version": "4.4.3" }',
    });

    expect(installedVersion).toEqual({
      outcome: "ok",
      value: "4.4.3",
    });
  });

  it("fails naming a manifest that names no version", () => {
    const refusedVersions = [
      installedVersionOf({ manifestText: '{ "name": "zod" }' }),
      installedVersionOf({ manifestText: "{" }),
    ];

    expect(refusedVersions).toEqual([
      {
        outcome: "failed",
        error: { kind: "manifest-invalid", detail: "its package.json names no version" },
      },
      { outcome: "failed", error: { kind: "manifest-invalid", detail: expect.any(String) } },
    ]);
  });
});
