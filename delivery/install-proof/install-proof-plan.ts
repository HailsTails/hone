import { z } from "zod";

import type { ExecutionFailure } from "../../src/domain/process/execution-failure.ts";
import type { ParserText } from "../../src/domain/report/parser-text.ts";
import type { Result } from "../../src/domain/result.ts";
import { TOOL_IDENTITY, type ToolIdentity } from "../../src/domain/rule-set/tool-identity.ts";
import type { UnavailablePeer, UnavailablePeers } from "../../src/domain/runner/runner-failure.ts";
import { mapTextToJson } from "../../src/infrastructure/content-files/parsed-json.ts";
import { mapRunLoadFailureToLines } from "../../src/infrastructure/printed-report/load-failures/load-failure-lines.ts";

export type EntryKind = "folder" | "file";

export type EntryDisposition = "left-out" | "kept";

type ExactLine = { readonly kind: "exact"; readonly text: string };

export type ExpectedLine = ExactLine | { readonly kind: "prose"; readonly pattern: RegExp };

export type StepExpectation = {
  readonly exitCode: number;
  readonly output: readonly ExpectedLine[];
};

export type NotExitedCause =
  | { readonly kind: "directory-not-absolute"; readonly directory: string }
  | { readonly kind: "run-failed"; readonly failure: ExecutionFailure };

export type StepRun =
  | { readonly outcome: "exited"; readonly exitCode: number; readonly output: string }
  | { readonly outcome: "not-exited"; readonly cause: NotExitedCause };

export type JudgedStepFault = {
  readonly kind: "not-as-expected";
  readonly expectation: StepExpectation;
  readonly run: StepRun;
};

export type ConsumerFixture = "audit" | "eslint" | "team" | "workspace";

export type ProofAction =
  | { readonly kind: "check"; readonly expectation: StepExpectation }
  | { readonly kind: "project"; readonly expectation: StepExpectation }
  | { readonly kind: "upgrade"; readonly expectation: StepExpectation }
  | { readonly kind: "commit"; readonly message: string }
  | { readonly kind: "read"; readonly path: string; readonly text: string }
  | { readonly kind: "typecheck"; readonly project: string; readonly expectation: StepExpectation }
  | { readonly kind: "lint"; readonly directory: string; readonly expectation: StepExpectation }
  | { readonly kind: "run"; readonly script: string; readonly expectation: StepExpectation };

export type ProofToolchain =
  | "typescript-floor"
  | "current"
  | "eslint-9"
  | "oxlint-floor"
  | "typescript-config"
  | "without-typescript-eslint-plugin";

export type TypeStripping = "disabled" | "enabled";

export type CommandScript = "check" | "project" | "upgrade";

export type ConsumerSetup = {
  readonly replace: readonly string[];
  readonly files: readonly { readonly name: string; readonly text: string }[];
};

export type ProofCase = {
  readonly consumer: string;
  readonly fixture: ConsumerFixture;
  readonly toolchain: ProofToolchain;
  readonly typeStripping: TypeStripping;
  readonly actions: readonly ProofAction[];
  readonly setup?: ConsumerSetup;
};

export const PACKAGE_MANAGER_KEY = "packageManager";

export const MINIMUM_RELEASE_AGE_KEY = "minimumReleaseAge";

export const VERSION_KEY = "version";

export type ManifestFault =
  | ParserText<"json">
  | { readonly kind: "loader-pin-missing"; readonly loader: string }
  | { readonly kind: "peer-pin-missing"; readonly pinName: string; readonly peer: string }
  | {
      readonly kind: "pin-not-an-alias";
      readonly pinName: string;
      readonly pin: string;
      readonly peer: string;
    }
  | { readonly kind: "peer-undeclared"; readonly peer: string }
  | { readonly kind: "pin-sections-unread"; readonly fields: readonly string[] }
  | { readonly kind: "package-manager-unpinned"; readonly key: typeof PACKAGE_MANAGER_KEY }
  | { readonly kind: "release-age-unset"; readonly key: typeof MINIMUM_RELEASE_AGE_KEY }
  | { readonly kind: "version-unnamed"; readonly key: typeof VERSION_KEY };

const V2_CONFIG = "hone.config.json";
const V2_PROJECTION = "hone.eslint.mjs";

const namedSettings = (request: {
  readonly checks: Readonly<Record<string, "walker" | "eslint">>;
  readonly forfeiture?: "elsewhere";
  readonly eslintConfigLookup?: "nearest-to-file";
  readonly eslintProjectionKind?: "ts";
}): string => `${JSON.stringify({ version: 2, ruleSets: {}, ...request }, null, 2)}\n`;

const CONFIG_WITH_HONE =
  'import projection from "./hone.eslint.mjs";\nexport default [{ files: ["**/*.{ts,tsx,mts,cts}"] }, ...projection];\n';

const WALKER_SETUP: ConsumerSetup = {
  replace: ["disciplines.json", "src/plain.test.ts"],
  files: [
    {
      name: V2_CONFIG,
      text: namedSettings({
        checks: {
          "branch-in-a-test#test-body": "walker",
          "unit-without-a-running-test#companion-test-file": "walker",
        },
        forfeiture: "elsewhere",
      }),
    },
    {
      name: "src/plain.test.ts",
      text: 'import { expect, it } from "vitest";\nit("holds three", () => { if (true) expect(3).toBe(3); });\n',
    },
    {
      name: "hone-records/debt/branch-in-a-test.json",
      text: '{"version":2,"records":[{"answers":"branch-in-a-test#test-body","file":"src/plain.test.ts","findings":1}]}\n',
    },
  ],
};

const ESLINT_SETUP: ConsumerSetup = {
  replace: ["disciplines.json", "disciplines.eslint.mjs", "eslint.config.mjs"],
  files: [
    {
      name: V2_CONFIG,
      text: namedSettings({
        checks: {
          "authored-class-or-this#class-keyword": "eslint",
          "authored-class-or-this#static-members-only": "eslint",
        },
      }),
    },
    { name: "eslint.config.mjs", text: CONFIG_WITH_HONE },
  ],
};

const WORKSPACE_SETUP: ConsumerSetup = {
  replace: ["disciplines.json", "discipline-exceptions.json", "eslint.config.mjs"],
  files: [
    {
      name: V2_CONFIG,
      text: namedSettings({
        checks: { "authored-class-or-this#class-keyword": "eslint" },
        forfeiture: "elsewhere",
      }),
    },
    { name: "eslint.config.mjs", text: CONFIG_WITH_HONE },
    { name: "packages/web/eslint.config.mjs", text: CONFIG_WITH_HONE },
    {
      name: "hone-records/debt/authored-class-or-this.json",
      text: '{"version":2,"records":[{"answers":"authored-class-or-this#class-keyword","file":"packages/web/src/legacy.ts","findings":1,"note":"existing debt in a legacy file, recorded at adoption"}]}\n',
    },
  ],
};

const PACKAGE_CONFIG_PARSING_TS =
  'import parser from "@typescript-eslint/parser";\nimport projection from "./hone.eslint.mjs";\nexport default [{ files: ["**/*.ts"], languageOptions: { parser } }, ...projection];\n';

const WORKSPACE_PACKAGE_CONFIG_SETUP: ConsumerSetup = {
  replace: ["disciplines.json", "discipline-exceptions.json", "eslint.config.mjs", "package.json"],
  files: [
    {
      name: V2_CONFIG,
      text: namedSettings({
        checks: { "authored-class-or-this#class-keyword": "eslint" },
        forfeiture: "elsewhere",
        eslintConfigLookup: "nearest-to-file",
      }),
    },
    { name: "packages/web/eslint.config.mjs", text: PACKAGE_CONFIG_PARSING_TS },
    {
      name: "packages/web/package.json",
      text: '{"name":"web","private":true,"type":"module","scripts":{"lint":"node lint.mjs ."}}\n',
    },
    {
      name: "hone-records/debt/authored-class-or-this.json",
      text: '{"version":2,"records":[{"answers":"authored-class-or-this#class-keyword","file":"packages/web/src/legacy.ts","findings":1,"note":"existing debt in a legacy file, recorded at adoption"}]}\n',
    },
  ],
};

const ESLINT_CHECKS = `import hone from "${TOOL_IDENTITY.packageName}/eslint-plugin";
export default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "error", "hone/authored-class-or-this#static-members-only": ["error",{"allowConstructorOnly":true,"allowEmpty":true,"allowStaticOnly":false,"allowWithDecorator":true}] } }];
`;

const ESLINT_PROJECTION = `import checks from "./hone.eslint.checks.mjs";
export default [...checks];
`;

const CLASS_SYMPTOM_LINE: ExpectedLine = {
  kind: "prose",
  pattern:
    /^authored-class-or-this: \S.+ node_modules\/@hailstails\/hone\/rules\/typescript\/symptoms\/authored-class-or-this\.md$/u,
};

const CLASS_FINDING_LINE: ExpectedLine = {
  kind: "prose",
  pattern:
    /^authored-class-or-this#class-keyword eslint src\/kept\.ts:1:7 export class Kept \{\} symptom: authored-class-or-this \(node_modules\/@hailstails\/hone\/rules\/typescript\/symptoms\/authored-class-or-this\.md\) may indicate: no-hidden-effects, one-reason-per-module, declared-not-asserted correct uses: authorised-location \([^)]+\) \S.*$/u,
};

const ONE_DEBT_LEFT_ELSEWHERE_LINE: ExpectedLine = {
  kind: "prose",
  pattern: /^forfeiture elsewhere: 1\b.+$/u,
};

const ESLINT_CHECK: ProofAction = {
  kind: "check",
  expectation: {
    exitCode: 1,
    output: [
      { kind: "exact", text: "findings (1)" },
      CLASS_FINDING_LINE,
      { kind: "exact", text: "symptoms (1)" },
      CLASS_SYMPTOM_LINE,
      { kind: "exact", text: "findings for authored-class-or-this#class-keyword: 1" },
      { kind: "exact", text: "verdict: fail" },
    ],
  },
};

const ESLINT_CONSUMER_ACTIONS: readonly ProofAction[] = [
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

const TYPESCRIPT_PROJECTION = "hone.eslint.ts";

const TYPESCRIPT_CHECKS = "hone.eslint.checks.ts";

const TYPESCRIPT_CONFIG_SETUP: ConsumerSetup = {
  replace: ["disciplines.json", "disciplines.eslint.mjs", "eslint.config.mjs"],
  files: [
    {
      name: V2_CONFIG,
      text: namedSettings({
        checks: {
          "authored-class-or-this#class-keyword": "eslint",
          "authored-class-or-this#static-members-only": "eslint",
        },
        eslintProjectionKind: "ts",
      }),
    },
    {
      name: "eslint.config.ts",
      text: 'import parser from "@typescript-eslint/parser";\nimport projection from "./hone.eslint.js";\nexport default [{ files: ["**/*.ts"], languageOptions: { parser } }, ...projection];\n',
    },
  ],
};

const TYPESCRIPT_CONFIG_CHECKS = `import hone from "${TOOL_IDENTITY.packageName}/eslint-plugin";
const checks: {
  name: string;
  files: string[];
  ignores?: string[];
  plugins?: Record<string, object>;
  rules: Record<string, "error" | "off" | ["error", ...unknown[]]>;
}[] = [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["${TYPESCRIPT_PROJECTION}", "${TYPESCRIPT_CHECKS}"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "error", "hone/authored-class-or-this#static-members-only": ["error",{"allowConstructorOnly":true,"allowEmpty":true,"allowStaticOnly":false,"allowWithDecorator":true}] } }];
export default checks;
`;

const TYPESCRIPT_CONFIG_PROJECTION = `import checks from "./hone.eslint.checks.js";
const projection: {
  name: string;
  files: string[];
  ignores?: string[];
  plugins?: Record<string, object>;
  rules: Record<string, "error" | "off" | ["error", ...unknown[]]>;
}[] = [...checks];
export default projection;
`;

const TYPESCRIPT_CONFIG_ACTIONS: readonly ProofAction[] = [
  {
    kind: "project",
    expectation: {
      exitCode: 0,
      output: [
        { kind: "exact", text: `${TYPESCRIPT_PROJECTION} written` },
        { kind: "exact", text: `${TYPESCRIPT_CHECKS} written` },
      ],
    },
  },
  { kind: "read", path: TYPESCRIPT_PROJECTION, text: TYPESCRIPT_CONFIG_PROJECTION },
  { kind: "read", path: TYPESCRIPT_CHECKS, text: TYPESCRIPT_CONFIG_CHECKS },
  { kind: "commit", message: "project" },
  ESLINT_CHECK,
];

const AUDIT_CONSUMER_ACTIONS: readonly ProofAction[] = [
  {
    kind: "check",
    expectation: {
      exitCode: 1,
      output: [
        { kind: "exact", text: "editions (1)" },
        { kind: "exact", text: "branch-in-a-test#test-body walker edition 1 of 5" },
        { kind: "exact", text: "findings (1)" },
        {
          kind: "prose",
          pattern:
            /^unit-without-a-running-test#companion-test-file walker src\/kept\.ts:1:0 .+ symptom: unit-without-a-running-test \(node_modules\/@hailstails\/hone\/rules\/typescript\/symptoms\/unit-without-a-running-test\.md\) may indicate: tested-where-its-owned$/u,
        },
        { kind: "exact", text: "answered (1)" },
        {
          kind: "prose",
          pattern:
            /^branch-in-a-test#test-body walker src\/plain\.test\.ts:2:26 if \(true\) expect\(3\)\.toBe\(3\); \}\); {2}form: branching-with-if \(node_modules\/@hailstails\/hone\/rules\/typescript\/symptoms\/branch-in-a-test\/test-body\.md#branching-with-if\) fix: .+ \(node_modules\/@hailstails\/hone\/rules\/typescript\/recipes\/it-each-over-typed-rows\/branching-with-if\.md, node_modules\/@hailstails\/hone\/rules\/typescript\/recipes\/whole-written-out-expectation\/branching-with-if\.md\) answered by debt$/u,
        },
        { kind: "exact", text: "assessment (1)" },
        ONE_DEBT_LEFT_ELSEWHERE_LINE,
        { kind: "exact", text: "symptoms (1)" },
        {
          kind: "prose",
          pattern:
            /^unit-without-a-running-test: \S.+ node_modules\/@hailstails\/hone\/rules\/typescript\/symptoms\/unit-without-a-running-test\.md$/u,
        },
        { kind: "exact", text: "findings for unit-without-a-running-test#companion-test-file: 1" },
        ONE_DEBT_LEFT_ELSEWHERE_LINE,
        { kind: "exact", text: "verdict: fail (partial assessment)" },
      ],
    },
  },
];

const MISSING_ESLINT_PLUGIN: UnavailablePeer = {
  packageName: "@typescript-eslint/eslint-plugin",
  peer: "optional",
  supported: "^8.58.0",
  found: { state: "not-installed" },
};

export const mapUnavailablePeersToLines = (request: {
  readonly peers: UnavailablePeers;
}): readonly ExactLine[] =>
  mapRunLoadFailureToLines({
    failure: {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [{ kind: "toolchain-unavailable", peers: request.peers }],
      },
    },
    upgradeCommand: undefined,
  }).map((text) => ({ kind: "exact", text }));

const ESLINT_MISSING_ACTIONS: readonly ProofAction[] = [
  {
    kind: "project",
    expectation: {
      exitCode: 2,
      output: mapUnavailablePeersToLines({
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^9.39.5 || ^10.15.0",
            found: { state: "not-installed" },
          },
          {
            packageName: "@typescript-eslint/parser",
            peer: "optional",
            supported: "^8.58.0",
            found: { state: "not-installed" },
          },
          MISSING_ESLINT_PLUGIN,
        ],
      }),
    },
  },
];

const CLASS_KEYWORD_SETUP: ConsumerSetup = {
  replace: ["disciplines.json", "disciplines.eslint.mjs", "eslint.config.mjs"],
  files: [
    {
      name: V2_CONFIG,
      text: namedSettings({ checks: { "authored-class-or-this#class-keyword": "eslint" } }),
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
        CLASS_FINDING_LINE,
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
      output: mapUnavailablePeersToLines({ peers: [MISSING_ESLINT_PLUGIN] }),
    },
  },
];

const WORKSPACE_SLICE = `import checks from "../../hone.eslint.checks.mjs";
export default [...checks,
{
  name: "hone/answered/authored-class-or-this#class-keyword",
  files: [
    "src/legacy.ts",
  ],
  rules: {
    "hone/authored-class-or-this#class-keyword": "off",
  },
}];
`;

const WORKSPACE_REPORT: readonly ExpectedLine[] = [
  { kind: "exact", text: "findings (1)" },
  {
    kind: "prose",
    pattern:
      /^authored-class-or-this#class-keyword eslint packages\/web\/src\/kept\.ts:1:7 export class Kept \{\} symptom: authored-class-or-this \(node_modules\/@hailstails\/hone\/rules\/typescript\/symptoms\/authored-class-or-this\.md\) may indicate: no-hidden-effects, one-reason-per-module, declared-not-asserted correct uses: authorised-location \([^)]+\) \S.*$/u,
  },
  { kind: "exact", text: "answered (1)" },
  {
    kind: "exact",
    text: "authored-class-or-this#class-keyword eslint packages/web/src/legacy.ts:1:7 export class Legacy {} answered by debt",
  },
  { kind: "exact", text: "available (1)" },
  { kind: "exact", text: "authored-class-or-this#static-members-only" },
  { kind: "exact", text: "assessment (1)" },
  ONE_DEBT_LEFT_ELSEWHERE_LINE,
  { kind: "exact", text: "symptoms (1)" },
  CLASS_SYMPTOM_LINE,
  { kind: "exact", text: "findings for authored-class-or-this#class-keyword: 1" },
  ONE_DEBT_LEFT_ELSEWHERE_LINE,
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

const SILENT_SUCCESS: StepExpectation = { exitCode: 0, output: [] };

const WRONG_FIELD_TYPES_REJECTED: ProofAction = {
  kind: "typecheck",
  project: "typing/tsconfig.wrong.json",
  expectation: {
    exitCode: 2,
    output: [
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
      { kind: "prose", pattern: /^typing\/wrong-rule-set\.mts\(3,260\): error TS2322: .+$/u },
    ],
  },
};

const TEAM_RULE_SET = "tools/disciplines/acme";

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
  { kind: "exact", text: "not-in-git (2)" },
  {
    kind: "exact",
    text: "tools/disciplines/acme/engines/eslint/direct-console/console-calls/acme.eslint-plugin.ts",
  },
  {
    kind: "exact",
    text: "tools/disciplines/acme/engines/walker/scratch-file/scratch-files/scratch-files.ts",
  },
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
  { kind: "prose", pattern: /^forfeiture later-change: 3\b.*\bhone\.config\.json\b.*$/u },
  { kind: "exact", text: "carried (2)" },
  {
    kind: "exact",
    text: "hone-records/acme/authorised-locations/scratch-file.json records[0] established lacks case, owes, whyChain",
  },
  { kind: "exact", text: "hone-records/acme/debt/scratch-file.json records[0] established" },
  { kind: "prose", pattern: /^forfeiture later-change: 3\b.*\bhone\.config\.json\b.*$/u },
  { kind: "exact", text: "verdict: pass (partial assessment)" },
];

const TEAM_FLOOR_ACTIONS: readonly ProofAction[] = [WRONG_FIELD_TYPES_REJECTED];

const TEAM_PIECES_TYPECHECKED: ProofAction = {
  kind: "typecheck",
  project: `${TEAM_RULE_SET}/tsconfig.pieces.json`,
  expectation: SILENT_SUCCESS,
};

const PLAN_WHY_CHAIN = {
  whys: [
    {
      why: "Why is plan.scratch.md committed?",
      because: "It is the page the build plan is read from",
      evidence: "plan.scratch.md line 1",
    },
    {
      why: "Why read the plan from a page?",
      because: "Reviewers open it beside the change",
      evidence: "The review guide links it",
    },
    {
      why: "Why one page rather than many?",
      because: "A single page is checked in one sitting",
      evidence: "The weekly agenda names one page",
    },
    {
      why: "Why not a tracker?",
      because: "Releases embed the page they were built from",
      evidence: "Release notes quote it",
    },
    {
      why: "Why does it stay?",
      because: "Every release ships its own plan",
      evidence: "The release checklist asks for it",
    },
  ],
  rootCause: "The release process embeds one plan page",
  owner: "Team",
};

const LEGACY_WHY_CHAIN = {
  whys: [
    {
      why: "Why is legacy.scratch.md committed?",
      because: "It predates the scratch rule",
      evidence: "legacy.scratch.md line 1",
    },
    {
      why: "Why was it never moved?",
      because: "An importer reads it by name",
      evidence: "The importer configuration",
    },
    {
      why: "Why does the importer name it?",
      because: "Its path is fixed in a partner contract",
      evidence: "The contract's appendix",
    },
    {
      why: "Why is the contract fixed?",
      because: "Renewal happens once a year",
      evidence: "The renewal calendar",
    },
    {
      why: "Why wait for renewal?",
      because: "The partner changes paths only then",
      evidence: "Their support reply",
    },
  ],
  rootCause: "A partner contract fixes the path until renewal",
  owner: "Team",
};

const TEAM_SETUP: ConsumerSetup = {
  replace: [],
  files: [
    {
      name: "discipline-exceptions.json",
      text: `${JSON.stringify({
        version: 1,
        exceptions: [
          {
            kind: "authorised-location",
            clause: "acme/ACME-2#scratch-files",
            file: "plan.scratch.md",
            reason: "the one plan kept in the repository",
            whyChain: PLAN_WHY_CHAIN,
          },
          {
            kind: "file-carve-out",
            clause: "acme/ACME-2#scratch-files",
            file: "legacy.scratch.md",
            reason: "kept from before the rule",
            whyChain: LEGACY_WHY_CHAIN,
          },
        ],
      })}\n`,
    },
    { name: "plan.scratch.md", text: "plan\n" },
    { name: "legacy.scratch.md", text: "legacy\n" },
  ],
};

const TEAM_ACTIONS: readonly ProofAction[] = [
  TEAM_PIECES_TYPECHECKED,
  {
    kind: "upgrade",
    expectation: {
      exitCode: 0,
      output: [
        { kind: "prose", pattern: /^\S.*$/u },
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
          kind: "prose",
          pattern: /^.*\btools\/disciplines\/acme\/rules\/version-one-names\.json\b.*$/u,
        },
        { kind: "exact", text: "acme/scratch-file#scratch-files recorded notes.scratch.md" },
        { kind: "exact", text: "acme/direct-console#console-calls recorded src/start-banner.ts" },
        {
          kind: "exact",
          text: "acme/scratch-file#scratch-files counted legacy.scratch.md: 1 finding",
        },
        { kind: "exact", text: "projected hone.eslint.mjs" },
        { kind: "prose", pattern: /^upgrade: \D*\b2\b\D*\b0\b\D*\b2\b\D*\b0\b\D*\b1\b.*$/u },
      ],
    },
  },
  { kind: "check", expectation: { exitCode: 0, output: TEAM_UPGRADED_REPORT } },
  { kind: "commit", message: "upgrade" },
  TEAM_PIECES_TYPECHECKED,
  {
    kind: "typecheck",
    project: `${TEAM_RULE_SET}/tsconfig.bundler.json`,
    expectation: SILENT_SUCCESS,
  },
  { kind: "typecheck", project: "typing/tsconfig.commonjs.json", expectation: SILENT_SUCCESS },
  WRONG_FIELD_TYPES_REJECTED,
  { kind: "run", script: `${TEAM_RULE_SET}/proof/testing-proof.ts`, expectation: SILENT_SUCCESS },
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
  { kind: "check", expectation: { exitCode: 0, output: TEAM_ANSWERED_REPORT } },
];

export const PROOF_CASES: readonly ProofCase[] = [
  {
    consumer: "audit",
    fixture: "audit",
    toolchain: "typescript-floor",
    typeStripping: "disabled",
    setup: WALKER_SETUP,
    actions: AUDIT_CONSUMER_ACTIONS,
  },
  {
    consumer: "eslint-10",
    fixture: "eslint",
    toolchain: "current",
    typeStripping: "disabled",
    setup: ESLINT_SETUP,
    actions: ESLINT_CONSUMER_ACTIONS,
  },
  {
    consumer: "eslint-9",
    fixture: "eslint",
    toolchain: "eslint-9",
    typeStripping: "disabled",
    setup: ESLINT_SETUP,
    actions: ESLINT_CONSUMER_ACTIONS,
  },
  {
    consumer: "eslint-typescript-config",
    fixture: "eslint",
    toolchain: "typescript-config",
    typeStripping: "disabled",
    setup: TYPESCRIPT_CONFIG_SETUP,
    actions: TYPESCRIPT_CONFIG_ACTIONS,
  },
  {
    consumer: "eslint-missing",
    fixture: "eslint",
    toolchain: "typescript-floor",
    typeStripping: "disabled",
    setup: ESLINT_SETUP,
    actions: ESLINT_MISSING_ACTIONS,
  },
  {
    consumer: "eslint-without-typescript-eslint-plugin",
    fixture: "eslint",
    toolchain: "without-typescript-eslint-plugin",
    typeStripping: "disabled",
    setup: CLASS_KEYWORD_SETUP,
    actions: CLASS_KEYWORD_WITHOUT_PLUGIN_ACTIONS,
  },
  {
    consumer: "eslint-reusing-without-typescript-eslint-plugin",
    fixture: "eslint",
    toolchain: "without-typescript-eslint-plugin",
    typeStripping: "disabled",
    setup: ESLINT_SETUP,
    actions: REUSING_WITHOUT_PLUGIN_ACTIONS,
  },
  {
    consumer: "team-floor",
    fixture: "team",
    toolchain: "typescript-floor",
    typeStripping: "disabled",
    actions: TEAM_FLOOR_ACTIONS,
  },
  {
    consumer: "team",
    fixture: "team",
    toolchain: "current",
    typeStripping: "enabled",
    setup: TEAM_SETUP,
    actions: TEAM_ACTIONS,
  },
  {
    consumer: "workspace",
    fixture: "workspace",
    toolchain: "current",
    typeStripping: "disabled",
    setup: WORKSPACE_SETUP,
    actions: WORKSPACE_ACTIONS,
  },
  {
    consumer: "workspace-package-config",
    fixture: "workspace",
    toolchain: "current",
    typeStripping: "disabled",
    setup: WORKSPACE_PACKAGE_CONFIG_SETUP,
    actions: WORKSPACE_ACTIONS,
  },
  {
    consumer: "oxlint-floor",
    fixture: "eslint",
    toolchain: "oxlint-floor",
    typeStripping: "disabled",
    setup: {
      replace: ["disciplines.json", "disciplines.eslint.mjs", "eslint.config.mjs", "src/kept.ts"],
      files: [
        {
          name: V2_CONFIG,
          text: `${JSON.stringify({
            version: 2,
            ruleSets: {},
            forfeiture: "elsewhere",
            reportOutput: "counts",
            checks: {
              "authored-class-or-this#static-members-only": "oxlint",
              "name-off-its-casing#naming-convention": "oxlint",
            },
          })}\n`,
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
            { kind: "exact", text: "editions (1) informational" },
            { kind: "exact", text: "findings (2)" },
            { kind: "exact", text: "available (2) informational" },
            { kind: "exact", text: "assessment (1) informational" },
            { kind: "exact", text: "symptoms (2) guidance" },
            { kind: "exact", text: "findings for authored-class-or-this#static-members-only: 1" },
            { kind: "exact", text: "findings for name-off-its-casing#naming-convention: 1" },
            { kind: "prose", pattern: /^forfeiture elsewhere: 0\b.+$/u },
            { kind: "exact", text: "verdict: fail (partial assessment)" },
          ],
        },
      },
    ],
  },
];

export const packagedScriptsOf = (request: {
  readonly identity: ToolIdentity;
}): Readonly<Record<CommandScript, string>> => ({
  check: `${request.identity.command}:check`,
  project: `${request.identity.command}:project`,
  upgrade: `${request.identity.command}:upgrade`,
});

const TYPE_STRIPPING_OFF = "node-options=--no-experimental-strip-types\n";

export const consumerSettingsOf = (request: {
  readonly minimumReleaseAge: number;
  readonly typeStripping: TypeStripping;
}): string =>
  `minimum-release-age=${request.minimumReleaseAge}\n${request.typeStripping === "disabled" ? TYPE_STRIPPING_OFF : ""}`;

export const packagedConsumerManifest = (request: {
  readonly identity: ToolIdentity;
  readonly devDependencies: Readonly<Record<string, string>>;
  readonly packageManager: string;
}): string =>
  `${JSON.stringify(
    {
      private: true,
      type: "commonjs",
      packageManager: request.packageManager,
      scripts: {
        [packagedScriptsOf(request).check]: `${request.identity.command} check --repo .`,
        [packagedScriptsOf(request).project]: `${request.identity.command} project --repo .`,
        [packagedScriptsOf(request).upgrade]: `${request.identity.command} upgrade --repo .`,
      },
      devDependencies: request.devDependencies,
    },
    null,
    2,
  )}\n`;

export const mapExpectedLineToText = (request: { readonly line: ExpectedLine }): string => {
  switch (request.line.kind) {
    case "exact":
      return request.line.text;
    case "prose":
      return request.line.pattern.source;
  }
};

type LineMatch = "matches" | "differs";

const matchExpectedLine = (request: {
  readonly line: ExpectedLine;
  readonly text: string;
}): LineMatch => {
  switch (request.line.kind) {
    case "exact":
      return request.text === request.line.text ? "matches" : "differs";
    case "prose":
      return request.line.pattern.test(request.text) ? "matches" : "differs";
  }
};

const matchOutput = (request: {
  readonly expected: readonly ExpectedLine[];
  readonly output: string;
}): LineMatch => {
  const lines = request.output.split("\n");
  const completeLines = lines.slice(0, -1);
  return lines.at(-1) === "" &&
    completeLines.length === request.expected.length &&
    request.expected.every((line, index) => {
      const text = completeLines[index];
      return text !== undefined && matchExpectedLine({ line, text }) === "matches";
    })
    ? "matches"
    : "differs";
};

const PACKAGE_PAGE_PREFIX = `node_modules/${TOOL_IDENTITY.packageName}/`;

export const mapOutputToPackagePages = (request: {
  readonly output: string;
}): readonly string[] => [
  ...new Set(
    request.output
      .split(/[\s(),]+/)
      .filter((word) => word.startsWith(PACKAGE_PAGE_PREFIX))
      .map((word) => word.split("#")[0] ?? word),
  ),
];

export const judgeStep = (request: {
  readonly expectation: StepExpectation;
  readonly run: StepRun;
}): Result<null, JudgedStepFault> =>
  request.run.outcome === "exited" &&
  request.run.exitCode === request.expectation.exitCode &&
  matchOutput({ expected: request.expectation.output, output: request.run.output }) === "matches"
    ? { outcome: "ok", value: null }
    : { outcome: "failed", error: { kind: "not-as-expected", ...request } };
const toolchainManifestSchema = z.object({
  peerDependencies: z.record(z.string(), z.string()),
  devDependencies: z.record(z.string(), z.string()),
});

type ToolchainManifest = z.output<typeof toolchainManifestSchema>;

type FloorPins = Readonly<Record<string, string>>;

const TYPESCRIPT_FLOOR: FloorPins = { typescript: "typescript-floor" };

const TYPESCRIPT_ESLINT_FLOOR: FloorPins = {
  "@typescript-eslint/parser": "typescript-eslint-parser-floor",
  "@typescript-eslint/eslint-plugin": "typescript-eslint-plugin-floor",
};

const CURRENT: FloorPins = {
  typescript: "typescript",
  eslint: "eslint",
  "@typescript-eslint/parser": "@typescript-eslint/parser",
  "@typescript-eslint/eslint-plugin": "@typescript-eslint/eslint-plugin",
};

const FLOOR_PINS: Readonly<Record<ProofToolchain, FloorPins>> = {
  "typescript-floor": TYPESCRIPT_FLOOR,
  current: CURRENT,
  "eslint-9": { ...CURRENT, ...TYPESCRIPT_FLOOR, ...TYPESCRIPT_ESLINT_FLOOR, eslint: "eslint-9" },
  "oxlint-floor": {
    ...TYPESCRIPT_FLOOR,
    ...TYPESCRIPT_ESLINT_FLOOR,
    eslint: "eslint-9",
    oxlint: "oxlint",
  },
  "typescript-config": { ...CURRENT, jiti: "jiti" },
  "without-typescript-eslint-plugin": {
    typescript: "typescript",
    eslint: "eslint",
    "@typescript-eslint/parser": "@typescript-eslint/parser",
  },
};

const createManifestFailure = (fault: ManifestFault): Result<never, ManifestFault> => ({
  outcome: "failed",
  error: fault,
});

const readFloorVersion = (request: {
  readonly manifest: ToolchainManifest;
  readonly peer: string;
  readonly pinName: string;
}): Result<string, ManifestFault> => {
  const pin = request.manifest.devDependencies[request.pinName];
  if (request.peer === "jiti") {
    return pin === undefined
      ? createManifestFailure({ kind: "loader-pin-missing", loader: request.peer })
      : { outcome: "ok", value: pin };
  }
  if (pin === undefined) {
    return createManifestFailure({
      kind: "peer-pin-missing",
      pinName: request.pinName,
      peer: request.peer,
    });
  }
  const aliasPrefix = `npm:${request.peer}@`;
  const aliasedPin = request.pinName === request.peer ? `${aliasPrefix}${pin}` : pin;
  if (!aliasedPin.startsWith(aliasPrefix)) {
    return createManifestFailure({
      kind: "pin-not-an-alias",
      pinName: request.pinName,
      pin,
      peer: request.peer,
    });
  }
  return request.peer in request.manifest.peerDependencies
    ? { outcome: "ok", value: aliasedPin.slice(aliasPrefix.length) }
    : createManifestFailure({ kind: "peer-undeclared", peer: request.peer });
};

const readFloorVersions = (request: {
  readonly manifest: ToolchainManifest;
  readonly toolchain: ProofToolchain;
}): Result<FloorPins, ManifestFault> =>
  Object.entries(FLOOR_PINS[request.toolchain]).reduce<Result<FloorPins, ManifestFault>>(
    (sofar, [peer, pinName]) => {
      if (sofar.outcome === "failed") {
        return sofar;
      }
      const version = readFloorVersion({ manifest: request.manifest, peer, pinName });
      return version.outcome === "failed"
        ? version
        : { outcome: "ok", value: { ...sofar.value, [peer]: version.value } };
    },
    { outcome: "ok", value: {} },
  );

export const readToolchainPins = (request: {
  readonly developmentManifest: string;
  readonly toolchain: ProofToolchain;
}): Result<FloorPins, ManifestFault> => {
  const parsed = mapTextToJson({ text: request.developmentManifest });
  if (parsed.outcome === "failed") {
    return createManifestFailure(parsed.error);
  }
  const manifest = toolchainManifestSchema.safeParse(parsed.value);
  return manifest.success
    ? readFloorVersions({ manifest: manifest.data, toolchain: request.toolchain })
    : createManifestFailure({
        kind: "pin-sections-unread",
        fields: manifest.error.issues.map(({ path }) => path.join(".")),
      });
};

const packageManagerPinSchema = z.object({ [PACKAGE_MANAGER_KEY]: z.string().min(1) });

export const readPackageManagerPin = (request: {
  readonly developmentManifest: string;
}): Result<string, ManifestFault> => {
  const parsed = mapTextToJson({ text: request.developmentManifest });
  if (parsed.outcome === "failed") {
    return createManifestFailure(parsed.error);
  }
  const manifest = packageManagerPinSchema.safeParse(parsed.value);
  return manifest.success
    ? { outcome: "ok", value: manifest.data[PACKAGE_MANAGER_KEY] }
    : createManifestFailure({ kind: "package-manager-unpinned", key: PACKAGE_MANAGER_KEY });
};

const MINIMUM_RELEASE_AGE_SETTING = new RegExp(`^${MINIMUM_RELEASE_AGE_KEY}: (\\d+)$`, "m");

export const readMinimumReleaseAge = (request: {
  readonly workspaceSettings: string;
}): Result<number, ManifestFault> => {
  const setting = MINIMUM_RELEASE_AGE_SETTING.exec(request.workspaceSettings);
  return setting === null
    ? createManifestFailure({ kind: "release-age-unset", key: MINIMUM_RELEASE_AGE_KEY })
    : { outcome: "ok", value: Number(setting[1]) };
};

const installedManifestSchema = z.object({ [VERSION_KEY]: z.string().min(1) });

export const readInstalledVersion = (request: {
  readonly manifestText: string;
}): Result<string, ManifestFault> => {
  const parsed = mapTextToJson({ text: request.manifestText });
  if (parsed.outcome === "failed") {
    return createManifestFailure(parsed.error);
  }
  const manifest = installedManifestSchema.safeParse(parsed.value);
  return manifest.success
    ? { outcome: "ok", value: manifest.data[VERSION_KEY] }
    : createManifestFailure({ kind: "version-unnamed", key: VERSION_KEY });
};
