import { assert, describe, expect, it } from "vitest";

import {
  consumerSettingsOf,
  installedVersionOf,
  judgedStep,
  mapOutputToPackagePages,
  minimumReleaseAgeOf,
  PROOF_CASES,
  packageManagerPinOf,
  packagedConsumerManifest,
  packagedScriptsOf,
  type ConsumerSetup,
  type ExpectedLine,
  type ProofAction,
  type ProofCase,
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
    const failingReport =
      "findings (1)\nkept-symptom#kept-check walker src/kept.ts:1:0 export const kept = 1;\nsymptoms (1)\nkept-symptom: Kept symptom. Recipe: Kept recipe. Read node_modules/@hailstails/hone/rules/typescript/symptoms/kept-symptom.md\nverdict: fail\n";

    const judged = judgedStep({
      label: "audit check",
      expectation: FAILING,
      run: { outcome: "exited", exitCode: 1, output: failingReport },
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
    const developmentManifest = packageFiles["../../package.json"];
    assert.isDefined(developmentManifest);

    const toolchainPins = toolchainPinsOf({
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

    const toolchainPins = toolchainPinsOf({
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

    const toolchainPins = toolchainPinsOf({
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

    const toolchainPins = toolchainPinsOf({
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

    const pins = toolchainPinsOf({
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

    const pins = toolchainPinsOf({
      developmentManifest,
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

const V2_CONFIG = "hone.config.json";
const V2_PROJECTION = "hone.eslint.mjs";

const CONFIG_WITH_HONE =
  'import projection from "./hone.eslint.mjs";\nexport default [{ files: ["**/*.{ts,tsx,mts,cts}"] }, ...projection];\n';

const WALKER_SETUP = {
  replace: ["disciplines.json", "src/plain.test.ts"],
  files: [
    {
      name: V2_CONFIG,
      text: `{
  "version": 2,
  "ruleSets": {},
  "checks": {
    "branch-in-a-test#test-body": "walker",
    "unit-without-a-running-test#companion-test-file": "walker"
  },
  "forfeiture": "elsewhere"
}\n`,
    },
    {
      name: "src/plain.test.ts",
      text: 'import { expect, it } from "vitest";\nit("holds three", () => { if (true) expect(3).toBe(3); });\n',
    },
    {
      name: "hone-records/debt/branch-in-a-test.json",
      text: '{"version":2,"records":[{"answers":"branch-in-a-test#test-body","file":"src/plain.test.ts"}]}\n',
    },
  ],
};

const ESLINT_SETUP = {
  replace: ["disciplines.json", "disciplines.eslint.mjs", "eslint.config.mjs"],
  files: [
    {
      name: V2_CONFIG,
      text: `{
  "version": 2,
  "ruleSets": {},
  "checks": {
    "authored-class-or-this#class-keyword": "eslint",
    "authored-class-or-this#static-members-only": "eslint"
  }
}\n`,
    },
    { name: "eslint.config.mjs", text: CONFIG_WITH_HONE },
  ],
};

const WORKSPACE_SETUP = {
  replace: ["disciplines.json", "discipline-exceptions.json", "eslint.config.mjs"],
  files: [
    {
      name: V2_CONFIG,
      text: `{
  "version": 2,
  "ruleSets": {},
  "checks": {
    "authored-class-or-this#class-keyword": "eslint"
  },
  "forfeiture": "elsewhere"
}\n`,
    },
    { name: "eslint.config.mjs", text: CONFIG_WITH_HONE },
    { name: "packages/web/eslint.config.mjs", text: CONFIG_WITH_HONE },
    {
      name: "hone-records/debt/authored-class-or-this.json",
      text: '{"version":2,"records":[{"answers":"authored-class-or-this#class-keyword","file":"packages/web/src/legacy.ts","note":"existing debt in a legacy file, recorded at adoption"}]}\n',
    },
  ],
};

const PACKAGE_CONFIG_PARSING_TS =
  'import parser from "@typescript-eslint/parser";\nimport projection from "./hone.eslint.mjs";\nexport default [{ files: ["**/*.ts"], languageOptions: { parser } }, ...projection];\n';

const WORKSPACE_PACKAGE_CONFIG_SETUP = {
  replace: ["disciplines.json", "discipline-exceptions.json", "eslint.config.mjs", "package.json"],
  files: [
    {
      name: V2_CONFIG,
      text: `{
  "version": 2,
  "ruleSets": {},
  "checks": {
    "authored-class-or-this#class-keyword": "eslint"
  },
  "forfeiture": "elsewhere",
  "eslintConfigLookup": "nearest-to-file"
}\n`,
    },
    { name: "packages/web/eslint.config.mjs", text: PACKAGE_CONFIG_PARSING_TS },
    {
      name: "packages/web/package.json",
      text: '{"name":"web","private":true,"type":"module","scripts":{"lint":"node lint.mjs ."}}\n',
    },
    {
      name: "hone-records/debt/authored-class-or-this.json",
      text: '{"version":2,"records":[{"answers":"authored-class-or-this#class-keyword","file":"packages/web/src/legacy.ts","note":"existing debt in a legacy file, recorded at adoption"}]}\n',
    },
  ],
};

const ESLINT_CHECKS = `import hone from "@hailstails/hone/eslint-plugin";
export default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "error", "hone/authored-class-or-this#static-members-only": ["error",{"allowConstructorOnly":true,"allowEmpty":true,"allowStaticOnly":false,"allowWithDecorator":true}] } }];
`;

const ESLINT_PROJECTION = `import checks from "./hone.eslint.checks.mjs";
export default [...checks];
`;

const CLASS_SYMPTOM_LINE: ExpectedLine = {
  kind: "page-prose",
  opens: "authored-class-or-this: ",
  closes: " Read node_modules/@hailstails/hone/rules/typescript/symptoms/authored-class-or-this.md",
};

const ESLINT_CHECK: ProofAction = {
  kind: "check",
  expectation: {
    exitCode: 1,
    output: [
      { kind: "exact", text: "findings (1)" },
      {
        kind: "exact",
        text: "authored-class-or-this#class-keyword eslint src/kept.ts:1:7 export class Kept {} symptom: authored-class-or-this (node_modules/@hailstails/hone/rules/typescript/symptoms/authored-class-or-this.md) may indicate: no-hidden-effects, one-reason-per-module, declared-not-asserted correct uses: authorised-location (a class an outside library requires, such as an adapter extending its base class) in that adapter",
      },
      { kind: "exact", text: "symptoms (1)" },
      CLASS_SYMPTOM_LINE,
      { kind: "exact", text: "findings for authored-class-or-this#class-keyword: 1" },
      { kind: "exact", text: "verdict: fail" },
    ],
  },
};

const ESLINT_ACTIONS: readonly ProofAction[] = [
  {
    kind: "project",
    expectation: {
      exitCode: 0,
      output: [
        { kind: "exact", text: "hone.eslint.mjs written" },
        { kind: "exact", text: "hone.eslint.checks.mjs written" },
        { kind: "exact", text: "hone.eslint.d.mts written" },
        { kind: "exact", text: "hone.eslint.checks.d.mts written" },
      ],
    },
  },
  { kind: "read", path: V2_PROJECTION, text: ESLINT_PROJECTION },
  { kind: "read", path: "hone.eslint.checks.mjs", text: ESLINT_CHECKS },
  { kind: "commit", message: "project" },
  ESLINT_CHECK,
];

const TYPESCRIPT_CONFIG_SETUP = {
  replace: ["disciplines.json", "disciplines.eslint.mjs", "eslint.config.mjs"],
  files: [
    {
      name: V2_CONFIG,
      text: `{
  "version": 2,
  "ruleSets": {},
  "checks": {
    "authored-class-or-this#class-keyword": "eslint",
    "authored-class-or-this#static-members-only": "eslint"
  },
  "eslintProjectionKind": "ts"
}\n`,
    },
    {
      name: "eslint.config.ts",
      text: 'import parser from "@typescript-eslint/parser";\nimport projection from "./hone.eslint.js";\nexport default [{ files: ["**/*.ts"], languageOptions: { parser } }, ...projection];\n',
    },
  ],
};

const TYPESCRIPT_CONFIG_ACTIONS: readonly ProofAction[] = [
  {
    kind: "project",
    expectation: {
      exitCode: 0,
      output: [
        { kind: "exact", text: "hone.eslint.ts written" },
        { kind: "exact", text: "hone.eslint.checks.ts written" },
      ],
    },
  },
  {
    kind: "read",
    path: "hone.eslint.ts",
    text: `import checks from "./hone.eslint.checks.js";
const projection: {
  name: string;
  files: string[];
  ignores?: string[];
  plugins?: Record<string, object>;
  rules: Record<string, "error" | "off" | ["error", ...unknown[]]>;
}[] = [...checks];
export default projection;
`,
  },
  {
    kind: "read",
    path: "hone.eslint.checks.ts",
    text: `import hone from "@hailstails/hone/eslint-plugin";
const checks: {
  name: string;
  files: string[];
  ignores?: string[];
  plugins?: Record<string, object>;
  rules: Record<string, "error" | "off" | ["error", ...unknown[]]>;
}[] = [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.ts", "hone.eslint.checks.ts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "error", "hone/authored-class-or-this#static-members-only": ["error",{"allowConstructorOnly":true,"allowEmpty":true,"allowStaticOnly":false,"allowWithDecorator":true}] } }];
export default checks;
`,
  },
  { kind: "commit", message: "project" },
  ESLINT_CHECK,
];

const AUDIT_ACTIONS: readonly ProofAction[] = [
  {
    kind: "check",
    expectation: {
      exitCode: 1,
      output: [
        { kind: "exact", text: "editions (1)" },
        { kind: "exact", text: "branch-in-a-test#test-body walker edition 1 of 4" },
        { kind: "exact", text: "findings (1)" },
        {
          kind: "exact",
          text: "unit-without-a-running-test#companion-test-file walker src/kept.ts:1:0 missing co-located *.test.ts(x) sibling symptom: unit-without-a-running-test (node_modules/@hailstails/hone/rules/typescript/symptoms/unit-without-a-running-test.md) may indicate: tested-where-its-owned",
        },
        { kind: "exact", text: "answered (1)" },
        {
          kind: "page-prose",
          opens:
            "branch-in-a-test#test-body walker src/plain.test.ts:2:26 if (true) expect(3).toBe(3); });  form: branching-with-if (node_modules/@hailstails/hone/rules/typescript/symptoms/branch-in-a-test/test-body.md#branching-with-if) fix: ",
          closes:
            " (node_modules/@hailstails/hone/rules/typescript/recipes/it-each-over-typed-rows.md#branching-with-if, node_modules/@hailstails/hone/rules/typescript/recipes/whole-written-out-expectation.md#branching-with-if) answered by debt",
        },
        { kind: "exact", text: "assessment (1)" },
        {
          kind: "exact",
          text: "forfeiture elsewhere: 1 debt record not checked for forfeiture in this run",
        },
        { kind: "exact", text: "symptoms (1)" },
        {
          kind: "page-prose",
          opens: "unit-without-a-running-test: ",
          closes:
            " Read node_modules/@hailstails/hone/rules/typescript/symptoms/unit-without-a-running-test.md",
        },
        { kind: "exact", text: "findings for unit-without-a-running-test#companion-test-file: 1" },
        { kind: "exact", text: "verdict: fail (partial assessment)" },
      ],
    },
  },
];

const ESLINT_MISSING_ACTIONS: readonly ProofAction[] = [
  {
    kind: "project",
    expectation: {
      exitCode: 2,
      output: [
        {
          kind: "exact",
          text: "load failure: engine-failed eslint toolchain-unavailable eslint found not installed, supported ^9.39.5 || ^10.15.0; @typescript-eslint/parser found not installed, supported ^8.58.0; @typescript-eslint/eslint-plugin found not installed, supported ^8.58.0: add a supported version of each to the devDependencies of the repository root",
        },
      ],
    },
  },
];

const CLASS_KEYWORD_SETUP = {
  replace: ["disciplines.json", "disciplines.eslint.mjs", "eslint.config.mjs"],
  files: [
    {
      name: V2_CONFIG,
      text: `{
  "version": 2,
  "ruleSets": {},
  "checks": {
    "authored-class-or-this#class-keyword": "eslint"
  }
}
`,
    },
    { name: "eslint.config.mjs", text: CONFIG_WITH_HONE },
  ],
};

const CLASS_KEYWORD_WITHOUT_PLUGIN_ACTIONS: readonly ProofAction[] = [
  {
    kind: "project",
    expectation: {
      exitCode: 0,
      output: [
        { kind: "exact", text: "hone.eslint.mjs written" },
        { kind: "exact", text: "hone.eslint.checks.mjs written" },
        { kind: "exact", text: "hone.eslint.d.mts written" },
        { kind: "exact", text: "hone.eslint.checks.d.mts written" },
      ],
    },
  },
  { kind: "commit", message: "project" },
  {
    kind: "check",
    expectation: {
      exitCode: 1,
      output: [
        { kind: "exact", text: "findings (1)" },
        {
          kind: "exact",
          text: "authored-class-or-this#class-keyword eslint src/kept.ts:1:7 export class Kept {} symptom: authored-class-or-this (node_modules/@hailstails/hone/rules/typescript/symptoms/authored-class-or-this.md) may indicate: no-hidden-effects, one-reason-per-module, declared-not-asserted correct uses: authorised-location (a class an outside library requires, such as an adapter extending its base class) in that adapter",
        },
        { kind: "exact", text: "available (1)" },
        { kind: "exact", text: "authored-class-or-this#static-members-only" },
        { kind: "exact", text: "symptoms (1)" },
        CLASS_SYMPTOM_LINE,
        { kind: "exact", text: "findings for authored-class-or-this#class-keyword: 1" },
        { kind: "exact", text: "verdict: fail" },
      ],
    },
  },
];

const REUSING_WITHOUT_PLUGIN_ACTIONS: readonly ProofAction[] = [
  {
    kind: "project",
    expectation: {
      exitCode: 0,
      output: [
        { kind: "exact", text: "hone.eslint.mjs written" },
        { kind: "exact", text: "hone.eslint.checks.mjs written" },
        { kind: "exact", text: "hone.eslint.d.mts written" },
        { kind: "exact", text: "hone.eslint.checks.d.mts written" },
      ],
    },
  },
  { kind: "read", path: V2_PROJECTION, text: ESLINT_PROJECTION },
  { kind: "read", path: "hone.eslint.checks.mjs", text: ESLINT_CHECKS },
  { kind: "commit", message: "project" },
  {
    kind: "check",
    expectation: {
      exitCode: 2,
      output: [
        {
          kind: "exact",
          text: "load failure: engine-failed eslint toolchain-unavailable @typescript-eslint/eslint-plugin found not installed, supported ^8.58.0: add a supported version to the devDependencies of the repository root",
        },
      ],
    },
  },
];

const WORKSPACE_SLICE = `import checks from "../../hone.eslint.checks.mjs";
export default [...checks,
{ name: "hone/answered/authored-class-or-this#class-keyword", files: ["src/legacy.ts"], rules: { "hone/authored-class-or-this#class-keyword": "off" } }];
`;

const WORKSPACE_REPORT: readonly ExpectedLine[] = [
  { kind: "exact", text: "findings (1)" },
  {
    kind: "exact",
    text: "authored-class-or-this#class-keyword eslint packages/web/src/kept.ts:1:7 export class Kept {} symptom: authored-class-or-this (node_modules/@hailstails/hone/rules/typescript/symptoms/authored-class-or-this.md) may indicate: no-hidden-effects, one-reason-per-module, declared-not-asserted correct uses: authorised-location (a class an outside library requires, such as an adapter extending its base class) in that adapter",
  },
  { kind: "exact", text: "answered (1)" },
  {
    kind: "exact",
    text: "authored-class-or-this#class-keyword eslint packages/web/src/legacy.ts:1:7 export class Legacy {} answered by debt",
  },
  { kind: "exact", text: "available (1)" },
  { kind: "exact", text: "authored-class-or-this#static-members-only" },
  { kind: "exact", text: "assessment (1)" },
  {
    kind: "exact",
    text: "forfeiture elsewhere: 1 debt record not checked for forfeiture in this run",
  },
  { kind: "exact", text: "symptoms (1)" },
  CLASS_SYMPTOM_LINE,
  { kind: "exact", text: "findings for authored-class-or-this#class-keyword: 1" },
  { kind: "exact", text: "verdict: fail (partial assessment)" },
];

const WORKSPACE_ACTIONS: readonly ProofAction[] = [
  {
    kind: "project",
    expectation: {
      exitCode: 0,
      output: [
        { kind: "exact", text: "hone.eslint.mjs written" },
        { kind: "exact", text: "hone.eslint.checks.mjs written" },
        { kind: "exact", text: "packages/web/hone.eslint.mjs written" },
        { kind: "exact", text: "hone.eslint.d.mts written" },
        { kind: "exact", text: "hone.eslint.checks.d.mts written" },
        { kind: "exact", text: "packages/web/hone.eslint.d.mts written" },
      ],
    },
  },
  { kind: "read", path: "packages/web/hone.eslint.mjs", text: WORKSPACE_SLICE },
  { kind: "commit", message: "project" },
  { kind: "check", expectation: { exitCode: 1, output: WORKSPACE_REPORT } },
  {
    kind: "lint",
    directory: "packages/web",
    expectation: {
      exitCode: 1,
      output: [
        { kind: "exact", text: "src/kept.ts:1:8 hone/authored-class-or-this#class-keyword" },
      ],
    },
  },
];

const WRONG_FIELD_REPORT: readonly ExpectedLine[] = [
  {
    kind: "exact",
    text: "typing/wrong-piece-settings.mts(7,37): error TS2344: Type '{ pluginNamespace: string; pluginModule: string; rule: number; }' does not satisfy the constraint 'EslintPieceSettings'.",
  },
  {
    kind: "exact",
    text: "  Type '{ pluginNamespace: string; pluginModule: string; rule: number; }' is not assignable to type 'EslintModulePieceSettings'.",
  },
  { kind: "exact", text: "    Types of property 'rule' are incompatible." },
  { kind: "exact", text: "      Type 'number' is not assignable to type 'string'." },
  {
    kind: "exact",
    text: "typing/wrong-piece.mts(16,27): error TS2345: Argument of type '{ check: `${string}#${string}`; anchor: Anchor; snippet: number; }' is not assignable to parameter of type 'PieceHit'.",
  },
  { kind: "exact", text: "  Types of property 'snippet' are incompatible." },
  { kind: "exact", text: "    Type 'number' is not assignable to type 'string'." },
  {
    kind: "exact",
    text: "typing/wrong-rule-set.mts(3,260): error TS2322: Type '\"lint\"' is not assignable to type 'SeenBy'.",
  },
];

const WRONG_FIELDS_REJECTED: ProofAction = {
  kind: "typecheck",
  project: "typing/tsconfig.wrong.json",
  expectation: { exitCode: 2, output: WRONG_FIELD_REPORT },
};

const TEAM_SETUP: ConsumerSetup = {
  replace: [],
  files: [
    {
      name: "discipline-exceptions.json",
      text: '{"version":1,"exceptions":[{"kind":"authorised-location","clause":"acme/ACME-2#scratch-files","file":"plan.scratch.md","reason":"the one plan kept in the repository","whyChain":{"whys":[{"why":"Why is plan.scratch.md committed?","because":"It is the page the build plan is read from","evidence":"plan.scratch.md line 1"},{"why":"Why read the plan from a page?","because":"Reviewers open it beside the change","evidence":"The review guide links it"},{"why":"Why one page rather than many?","because":"A single page is checked in one sitting","evidence":"The weekly agenda names one page"},{"why":"Why not a tracker?","because":"Releases embed the page they were built from","evidence":"Release notes quote it"},{"why":"Why does it stay?","because":"Every release ships its own plan","evidence":"The release checklist asks for it"}],"rootCause":"The release process embeds one plan page","owner":"Team"}},{"kind":"file-carve-out","clause":"acme/ACME-2#scratch-files","file":"legacy.scratch.md","reason":"kept from before the rule","whyChain":{"whys":[{"why":"Why is legacy.scratch.md committed?","because":"It predates the scratch rule","evidence":"legacy.scratch.md line 1"},{"why":"Why was it never moved?","because":"An importer reads it by name","evidence":"The importer configuration"},{"why":"Why does the importer name it?","because":"Its path is fixed in a partner contract","evidence":"The contract\'s appendix"},{"why":"Why is the contract fixed?","because":"Renewal happens once a year","evidence":"The renewal calendar"},{"why":"Why wait for renewal?","because":"The partner changes paths only then","evidence":"Their support reply"}],"rootCause":"A partner contract fixes the path until renewal","owner":"Team"}}]}\n',
    },
    { name: "plan.scratch.md", text: "plan\n" },
    { name: "legacy.scratch.md", text: "legacy\n" },
  ],
};

const TEAM_ANSWERED_REPORT: readonly ExpectedLine[] = [
  { kind: "exact", text: "editions (1)" },
  { kind: "exact", text: "acme/scratch-file#scratch-files walker edition 1 of 2" },
  { kind: "exact", text: "answered (4)" },
  {
    kind: "exact",
    text: 'acme/direct-console#console-calls eslint src/start-banner.ts:1:0 console.log("web started"); answered by debt',
  },
  {
    kind: "exact",
    text: "acme/scratch-file#scratch-files walker legacy.scratch.md:1:0 legacy.scratch.md answered by debt carried",
  },
  {
    kind: "exact",
    text: "acme/scratch-file#scratch-files walker notes.scratch.md:1:0 notes.scratch.md answered by debt",
  },
  {
    kind: "exact",
    text: "acme/scratch-file#scratch-files walker plan.scratch.md:1:0 plan.scratch.md answered by authorised-location carried",
  },
  { kind: "exact", text: "carried (2)" },
  {
    kind: "exact",
    text: "hone-records/acme/authorised-locations/scratch-file.json records[0] established lacks case, owes, whyChain",
  },
  { kind: "exact", text: "hone-records/acme/debt/scratch-file.json records[0] established" },
  { kind: "exact", text: "verdict: pass" },
];

const TEAM_UPGRADED_REPORT: readonly ExpectedLine[] = [
  { kind: "exact", text: "editions (1)" },
  { kind: "exact", text: "acme/scratch-file#scratch-files walker edition 1 of 2" },
  { kind: "exact", text: "answered (4)" },
  {
    kind: "exact",
    text: 'acme/direct-console#console-calls eslint src/start-banner.ts:1:0 console.log("web started"); answered by debt',
  },
  {
    kind: "exact",
    text: "acme/scratch-file#scratch-files walker legacy.scratch.md:1:0 legacy.scratch.md answered by debt carried",
  },
  {
    kind: "exact",
    text: "acme/scratch-file#scratch-files walker notes.scratch.md:1:0 notes.scratch.md answered by debt",
  },
  {
    kind: "exact",
    text: "acme/scratch-file#scratch-files walker plan.scratch.md:1:0 plan.scratch.md answered by authorised-location carried",
  },
  { kind: "exact", text: "assessment (1)" },
  {
    kind: "exact",
    text: "forfeiture later-change: 3 debt records not checked for forfeiture in this run, because the base revision holds no hone.config.json; a later change whose base holds it checks them",
  },
  { kind: "exact", text: "carried (2)" },
  {
    kind: "exact",
    text: "hone-records/acme/authorised-locations/scratch-file.json records[0] established lacks case, owes, whyChain",
  },
  { kind: "exact", text: "hone-records/acme/debt/scratch-file.json records[0] established" },
  { kind: "exact", text: "verdict: pass (partial assessment)" },
];

const TEAM_ACTIONS: readonly ProofAction[] = [
  {
    kind: "typecheck",
    project: "tools/disciplines/acme/tsconfig.pieces.json",
    expectation: SILENT,
  },
  {
    kind: "upgrade",
    expectation: {
      exitCode: 0,
      output: [
        { kind: "exact", text: "upgraded from version 1" },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/rules/principles/repository-ready.md",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/rules/principles/repository-ready.json",
        },
        { kind: "exact", text: "wrote tools/disciplines/acme/rules/cases/changes-a-repository.md" },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/rules/cases/changes-a-repository.json",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/rules/typescript/symptoms/direct-console.md",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/rules/typescript/symptoms/direct-console.json",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/rules/typescript/symptoms/scratch-file.md",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/rules/typescript/symptoms/scratch-file.json",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/rules/typescript/symptoms/direct-console/console-calls.md",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/rules/typescript/symptoms/direct-console/console-calls.json",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/rules/typescript/symptoms/scratch-file/scratch-files.md",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/rules/typescript/symptoms/scratch-file/scratch-files.json",
        },
        { kind: "exact", text: "wrote tools/disciplines/acme/rules/version-one-names.json" },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/engines/eslint/direct-console/console-calls/piece.json",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/engines/eslint/direct-console/console-calls/console-calls.examples.json",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/engines/walker/scratch-file/scratch-files/piece.json",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/engines/walker/scratch-file/scratch-files/scratch-files.examples.json",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/engines/eslint/direct-console/console-calls/acme.eslint-plugin.ts",
        },
        {
          kind: "exact",
          text: "wrote tools/disciplines/acme/engines/walker/scratch-file/scratch-files/scratch-files.ts",
        },
        { kind: "exact", text: "wrote hone.config.json" },
        { kind: "exact", text: "wrote hone-records/acme/authorised-locations/scratch-file.json" },
        { kind: "exact", text: "wrote hone-records/acme/debt/scratch-file.json" },
        { kind: "exact", text: "wrote hone.eslint.mjs" },
        { kind: "exact", text: "wrote hone.eslint.checks.mjs" },
        { kind: "exact", text: "wrote hone.eslint.d.mts" },
        { kind: "exact", text: "wrote hone.eslint.checks.d.mts" },
        { kind: "exact", text: "wrote hone-records/acme/debt/direct-console.json" },
        { kind: "exact", text: "rewrote eslint.config.mjs" },
        { kind: "exact", text: "removed discipline-exceptions.json" },
        { kind: "exact", text: "removed disciplines.eslint.mjs" },
        { kind: "exact", text: "removed disciplines.json" },
        { kind: "exact", text: "removed tools/disciplines/acme/rules/ACME-1/discipline.json" },
        {
          kind: "exact",
          text: "removed tools/disciplines/acme/mechanisms/eslint/ACME-1/piece.json",
        },
        { kind: "exact", text: "removed tools/disciplines/acme/rules/ACME-2/discipline.json" },
        {
          kind: "exact",
          text: "removed tools/disciplines/acme/mechanisms/audit/ACME-2/piece.json",
        },
        {
          kind: "exact",
          text: "removed tools/disciplines/acme/mechanisms/eslint/ACME-1/acme.eslint-plugin.ts",
        },
        {
          kind: "exact",
          text: "removed tools/disciplines/acme/mechanisms/audit/ACME-2/scratch-files.ts",
        },
        { kind: "exact", text: "removed tools/disciplines/acme/version-two-names.json" },
        { kind: "exact", text: "removed tools/disciplines/acme/mechanisms/eslint/ACME-1" },
        { kind: "exact", text: "removed tools/disciplines/acme/mechanisms/audit/ACME-2" },
        { kind: "exact", text: "removed tools/disciplines/acme/rules/ACME-1" },
        { kind: "exact", text: "removed tools/disciplines/acme/mechanisms/eslint" },
        { kind: "exact", text: "removed tools/disciplines/acme/rules/ACME-2" },
        { kind: "exact", text: "removed tools/disciplines/acme/mechanisms/audit" },
        { kind: "exact", text: "removed tools/disciplines/acme/mechanisms" },
        {
          kind: "exact",
          text: "authorised-location acme/ACME-2#scratch-files plan.scratch.md -> authorised-location scratch-file#scratch-files",
        },
        {
          kind: "exact",
          text: "file-carve-out acme/ACME-2#scratch-files legacy.scratch.md -> debt scratch-file#scratch-files",
        },
        { kind: "exact", text: "carried scratch-file#scratch-files plan.scratch.md" },
        { kind: "exact", text: "carried scratch-file#scratch-files legacy.scratch.md" },
        {
          kind: "exact",
          text: "keep tools/disciplines/acme/rules/version-one-names.json until the upgrade is on your main branch, then you can delete it: until then the check judges carried records by it",
        },
        { kind: "exact", text: "acme/scratch-file#scratch-files recorded notes.scratch.md" },
        { kind: "exact", text: "acme/direct-console#console-calls recorded src/start-banner.ts" },
        {
          kind: "exact",
          text: "acme/scratch-file#scratch-files counted legacy.scratch.md: 1 finding",
        },
        { kind: "exact", text: "projected hone.eslint.mjs" },
        {
          kind: "exact",
          text: "upgrade: records written 2, carried records removed 0, debt recorded 2, debt pruned 0, debt recounted 1; this version's check passes",
        },
      ],
    },
  },
  { kind: "check", expectation: { exitCode: 0, output: TEAM_UPGRADED_REPORT } },
  { kind: "commit", message: "upgrade" },
  {
    kind: "typecheck",
    project: "tools/disciplines/acme/tsconfig.pieces.json",
    expectation: SILENT,
  },
  {
    kind: "typecheck",
    project: "tools/disciplines/acme/tsconfig.bundler.json",
    expectation: SILENT,
  },
  { kind: "typecheck", project: "typing/tsconfig.commonjs.json", expectation: SILENT },
  WRONG_FIELDS_REJECTED,
  { kind: "run", script: "tools/disciplines/acme/proof/testing-proof.ts", expectation: SILENT },
  {
    kind: "project",
    expectation: {
      exitCode: 0,
      output: [
        { kind: "exact", text: "hone.eslint.mjs unchanged" },
        { kind: "exact", text: "hone.eslint.checks.mjs unchanged" },
        { kind: "exact", text: "hone.eslint.d.mts unchanged" },
        { kind: "exact", text: "hone.eslint.checks.d.mts unchanged" },
      ],
    },
  },
  {
    kind: "check",
    expectation: { exitCode: 0, output: TEAM_ANSWERED_REPORT },
  },
];

describe("the proof cases", () => {
  it("plans the supported packed consumers", () => {
    expect(PROOF_CASES).toHaveLength(12);
  });

  it.each<[number, ProofCase]>([
    [
      0,
      {
        consumer: "audit",
        fixture: "audit",
        toolchain: "typescript-floor",
        typeStripping: "disabled",
        setup: WALKER_SETUP,
        actions: AUDIT_ACTIONS,
      },
    ],
    [
      1,
      {
        consumer: "eslint-10",
        fixture: "eslint",
        toolchain: "current",
        typeStripping: "disabled",
        setup: ESLINT_SETUP,
        actions: ESLINT_ACTIONS,
      },
    ],
    [
      2,
      {
        consumer: "eslint-9",
        fixture: "eslint",
        toolchain: "eslint-9",
        typeStripping: "disabled",
        setup: ESLINT_SETUP,
        actions: ESLINT_ACTIONS,
      },
    ],
    [
      3,
      {
        consumer: "eslint-typescript-config",
        fixture: "eslint",
        toolchain: "typescript-config",
        typeStripping: "disabled",
        setup: TYPESCRIPT_CONFIG_SETUP,
        actions: TYPESCRIPT_CONFIG_ACTIONS,
      },
    ],
    [
      4,
      {
        consumer: "eslint-missing",
        fixture: "eslint",
        toolchain: "typescript-floor",
        typeStripping: "disabled",
        setup: ESLINT_SETUP,
        actions: ESLINT_MISSING_ACTIONS,
      },
    ],
    [
      5,
      {
        consumer: "eslint-without-typescript-eslint-plugin",
        fixture: "eslint",
        toolchain: "without-typescript-eslint-plugin",
        typeStripping: "disabled",
        setup: CLASS_KEYWORD_SETUP,
        actions: CLASS_KEYWORD_WITHOUT_PLUGIN_ACTIONS,
      },
    ],
    [
      6,
      {
        consumer: "eslint-reusing-without-typescript-eslint-plugin",
        fixture: "eslint",
        toolchain: "without-typescript-eslint-plugin",
        typeStripping: "disabled",
        setup: ESLINT_SETUP,
        actions: REUSING_WITHOUT_PLUGIN_ACTIONS,
      },
    ],
    [
      7,
      {
        consumer: "team-floor",
        fixture: "team",
        toolchain: "typescript-floor",
        typeStripping: "disabled",
        actions: [WRONG_FIELDS_REJECTED],
      },
    ],
    [
      8,
      {
        consumer: "team",
        fixture: "team",
        toolchain: "current",
        typeStripping: "enabled",
        setup: TEAM_SETUP,
        actions: TEAM_ACTIONS,
      },
    ],
    [
      9,
      {
        consumer: "workspace",
        fixture: "workspace",
        toolchain: "current",
        typeStripping: "disabled",
        setup: WORKSPACE_SETUP,
        actions: WORKSPACE_ACTIONS,
      },
    ],
    [
      10,
      {
        consumer: "workspace-package-config",
        fixture: "workspace",
        toolchain: "current",
        typeStripping: "disabled",
        setup: WORKSPACE_PACKAGE_CONFIG_SETUP,
        actions: WORKSPACE_ACTIONS,
      },
    ],
    [
      11,
      {
        consumer: "oxlint-floor",
        fixture: "eslint",
        toolchain: "oxlint-floor",
        typeStripping: "disabled",
        setup: {
          replace: [
            "disciplines.json",
            "disciplines.eslint.mjs",
            "eslint.config.mjs",
            "src/kept.ts",
          ],
          files: [
            {
              name: "hone.config.json",
              text: '{"version":2,"ruleSets":{},"forfeiture":"elsewhere","reportOutput":"counts","checks":{"authored-class-or-this#static-members-only":"oxlint","name-off-its-casing#naming-convention":"oxlint"}}\n',
            },
            { name: ".oxlintrc.json", text: '{"extends":["./hone.oxlint.json"]}\n' },
            {
              name: "src/kept.ts",
              text: 'export class Paths { static root = "/"; }\nexport function load_profile(): void {}\n',
            },
          ],
        },
        actions: [
          {
            kind: "project",
            expectation: {
              exitCode: 0,
              output: [{ kind: "exact", text: "hone.oxlint.json written" }],
            },
          },
          { kind: "commit", message: "project" },
          {
            kind: "check",
            expectation: {
              exitCode: 1,
              output: [
                { kind: "exact", text: "findings (2)" },
                { kind: "exact", text: "available (2) informational" },
                { kind: "exact", text: "assessment (1) informational" },
                { kind: "exact", text: "symptoms (2) guidance" },
                {
                  kind: "exact",
                  text: "findings for authored-class-or-this#static-members-only: 1",
                },
                { kind: "exact", text: "findings for name-off-its-casing#naming-convention: 1" },
                { kind: "exact", text: "verdict: fail (partial assessment)" },
              ],
            },
          },
        ],
      },
    ],
  ])("plans packed consumer %i", (index, expected) => {
    const planned = PROOF_CASES[index];

    expect(planned).toEqual(expected);
  });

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

    const packageManagerPin = packageManagerPinOf({
      developmentManifest,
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
    const workspaceSettings = packageFiles["../../pnpm-workspace.yaml"];
    assert.isDefined(workspaceSettings);

    const minimumReleaseAge = minimumReleaseAgeOf({
      workspaceSettings,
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
