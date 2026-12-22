import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import {
  commandLineOptionsOf,
  eslintInvocationsInScript,
  type OptionEffect,
  mapScriptsToScan,
  type Settlement,
  scriptCommandsOf,
  suppressionsLocationValuesOf,
} from "./package-script-scanner.ts";

const noClassAuthoring = "hone/no-class-authoring";
const ROOT_PACKAGE_JSON = "package.json";

const WEAKENS: OptionEffect = { kind: "weakens" };

describe("the ordinary script forms", () => {
  it.each([
    { script: "eslint . # don't add --fix", commands: [["eslint", "."]] },
    {
      script: "eslint . && echo it\\'s",
      commands: [
        ["eslint", "."],
        ["echo", "it's"],
      ],
    },
    { script: '"esl"int .', commands: [["eslint", "."]] },
    { script: "esl\\\nint . \\\n# don't add --fix", commands: [["eslint", "."]] },
  ])("reads $script", ({ script, commands }) => {
    const read = scriptCommandsOf({ script });

    expect(read).toEqual({ outcome: "ok", value: commands });
  });

  it.each([
    { script: "eslint_d --no-config-lookup .", command: "eslint_d", option: "--no-config-lookup" },
    {
      script: "eslint.cmd --no-config-lookup .",
      command: "eslint.cmd",
      option: "--no-config-lookup",
    },
    {
      script: "node_modules\\.bin\\eslint --no-config-lookup .",
      command: "node_modules\\.bin\\eslint",
      option: "--no-config-lookup",
    },
    {
      script: 'sh -c "eslint --rule hone/no-class-authoring:off"',
      command: "eslint",
      option: "--rule hone/no-class-authoring:off",
    },
  ])("reports the option in $script", ({ script, command, option }) => {
    const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
    assert(rootPackageJson.outcome === "ok");

    const scanned = mapScriptsToScan({
      path: rootPackageJson.value,
      scripts: { lint: script },
      selectedRules: [
        { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
      ],
    });

    expect(scanned).toEqual({
      outcome: "ok",
      value: {
        scriptOptions: [
          {
            location: "package.json",
            effect: WEAKENS,
            settlement: SETTLED,
            command,
            exceptions: [
              {
                kind: "command-line-option",
                check: "authored-class-or-this#class-keyword",
                location: "package.json",
                script: "lint",
                option,
              },
            ],
          },
        ],
        suppressionsLocations: [],
        unreadableScripts: [],
      },
    });
  });

  it.each([
    { script: "cat <<EOF\n# don't reset eslint\nEOF", form: "here-document" },
    { script: 'echo $("esl"int --no-config-lookup .)', form: "command-substitution" },
  ])("refuses $script when its text names ESLint", ({ script, form }) => {
    const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
    assert(rootPackageJson.outcome === "ok");

    const scanned = mapScriptsToScan({
      path: rootPackageJson.value,
      scripts: { lint: script },
      selectedRules: [
        { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
      ],
    });

    expect(scanned).toEqual({
      outcome: "ok",
      value: {
        scriptOptions: [],
        suppressionsLocations: [],
        unreadableScripts: [
          {
            command: "eslint",
            form,
            exceptions: [
              {
                kind: "command-line-option",
                check: "authored-class-or-this#class-keyword",
                location: "package.json",
                script: "lint",
                option: script,
              },
            ],
          },
        ],
      },
    });
  });

  it("reports a nested ESLint command when an outer sibling makes the script unreadable", () => {
    const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
    assert(rootPackageJson.outcome === "ok");

    const scanned = mapScriptsToScan({
      path: rootPackageJson.value,
      scripts: { lint: `sh -c 'eslint --ignore-pattern harmless.ts .'; echo "$(printf ok)"` },
      selectedRules: [
        { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
      ],
    });

    expect(scanned).toEqual({
      outcome: "ok",
      value: {
        scriptOptions: [],
        suppressionsLocations: [],
        unreadableScripts: [
          {
            command: "eslint",
            form: "command-substitution",
            exceptions: [
              {
                kind: "command-line-option",
                check: "authored-class-or-this#class-keyword",
                location: "package.json",
                script: "lint",
                option: `sh -c 'eslint --ignore-pattern harmless.ts .'; echo "$(printf ok)"`,
              },
            ],
          },
        ],
      },
    });
  });

  it("keeps a readable ESLint command beside an unsupported nested script", () => {
    const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
    assert(rootPackageJson.outcome === "ok");

    const scanned = mapScriptsToScan({
      path: rootPackageJson.value,
      scripts: { lint: "sh -c 'echo $(printf eslint)'; eslint --ignore-pattern harmless.ts ." },
      selectedRules: [
        { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
      ],
    });

    expect(scanned).toEqual({
      outcome: "ok",
      value: {
        scriptOptions: [
          {
            location: "package.json",
            effect: { kind: "ignores-pattern", pattern: "harmless.ts" },
            settlement: {
              kind: "not-plain",
              reason: {
                kind: "after-another-command",
                invocation: "eslint --ignore-pattern harmless.ts .",
              },
            },
            command: "eslint",
            exceptions: [
              {
                kind: "command-line-option",
                check: "authored-class-or-this#class-keyword",
                location: "package.json",
                script: "lint",
                option: "--ignore-pattern harmless.ts",
              },
            ],
          },
        ],
        suppressionsLocations: [],
        unreadableScripts: [
          {
            command: "eslint",
            form: "command-substitution",
            exceptions: [
              {
                kind: "command-line-option",
                check: "authored-class-or-this#class-keyword",
                location: "package.json",
                script: "lint",
                option: "sh -c 'echo $(printf eslint)'; eslint --ignore-pattern harmless.ts .",
              },
            ],
          },
        ],
      },
    });
  });
});

describe("eslintInvocationsInScript", () => {
  it.each([
    { script: "eslint src --quiet", options: ["src", "--quiet"] },
    { script: "npx eslint src", options: ["src"] },
    { script: "pnpm exec eslint src", options: ["src"] },
    { script: "./node_modules/.bin/eslint src", options: ["src"] },
  ])("recognises $script and gives its ESLint options", ({ script, options }) => {
    const invocations = eslintInvocationsInScript({ script });

    expect(invocations).toEqual([{ options }]);
  });

  it.each(["eslint-plugin-check src", "prettier --check eslint.config.mjs"])(
    "does not recognise %s as an invocation",
    (script) => {
      const invocations = eslintInvocationsInScript({ script });

      expect(invocations).toEqual([]);
    },
  );

  it("reads options a package manager forwards after -- the same way", () => {
    const invocations = eslintInvocationsInScript({
      script: "pnpm exec eslint src -- --rule 'hone/no-class-authoring: off'",
    });

    expect(invocations).toEqual([{ options: ["src", "--rule", "hone/no-class-authoring: off"] }]);
  });

  it("finds each invocation among a script's other commands, counting any command with an eslint token", () => {
    const invocations = eslintInvocationsInScript({ script: "cd sub; eslint src; echo eslint" });

    expect(invocations).toEqual([{ options: ["src"] }, { options: [] }]);
  });
});

describe("commandLineOptionsOf", () => {
  it("reports --rule in space form when its value names a selected rule id", () => {
    const commandLineOptions = commandLineOptionsOf({
      invocation: { options: ["src", "--rule", "hone/no-class-authoring: off"] },
      selectedRuleIds: [noClassAuthoring],
    });

    expect(commandLineOptions).toEqual([
      {
        option: "--rule hone/no-class-authoring: off",
        ruleIds: [noClassAuthoring],
        effect: WEAKENS,
      },
    ]);
  });

  it("reports --rule in = form when its value names a selected rule id", () => {
    const commandLineOptions = commandLineOptionsOf({
      invocation: { options: ["--rule=hone/no-class-authoring: off"] },
      selectedRuleIds: [noClassAuthoring],
    });

    expect(commandLineOptions).toEqual([
      {
        option: "--rule=hone/no-class-authoring: off",
        ruleIds: [noClassAuthoring],
        effect: WEAKENS,
      },
    ]);
  });

  it("matches a selected rule id after a comma and spaces in the --rule value", () => {
    const commandLineOptions = commandLineOptionsOf({
      invocation: { options: ["--rule", "no-console: off,   hone/no-class-authoring : off"] },
      selectedRuleIds: [noClassAuthoring],
    });

    expect(commandLineOptions).toEqual([
      {
        option: "--rule no-console: off,   hone/no-class-authoring : off",
        ruleIds: [noClassAuthoring],
        effect: WEAKENS,
      },
    ]);
  });

  it("names only the selected rule ids a --rule value names", () => {
    const commandLineOptions = commandLineOptionsOf({
      invocation: { options: ["--rule", "probe-lint/no-tmp-files: off"] },
      selectedRuleIds: [noClassAuthoring, "probe-lint/no-tmp-files"],
    });

    expect(commandLineOptions).toEqual([
      {
        option: "--rule probe-lint/no-tmp-files: off",
        ruleIds: ["probe-lint/no-tmp-files"],
        effect: WEAKENS,
      },
    ]);
  });

  it.each(["hone/no-class-authoring-x: off", "no-console: off", "discipline: off"])(
    "does not report --rule whose value %s names no selected rule id as a whole id",
    (ruleValue) => {
      const commandLineOptions = commandLineOptionsOf({
        invocation: { options: ["--rule", ruleValue] },
        selectedRuleIds: [noClassAuthoring],
      });

      expect(commandLineOptions).toEqual([]);
    },
  );

  it.each([
    [["--suppress-rule", "hone/no-class-authoring"], "--suppress-rule hone/no-class-authoring"],
    [["--suppress-rule=hone/no-class-authoring"], "--suppress-rule=hone/no-class-authoring"],
    [
      ["--suppress-rule", "no-console,hone/no-class-authoring"],
      "--suppress-rule no-console,hone/no-class-authoring",
    ],
  ])("reports %j when it names a selected rule id", (options, option) => {
    const commandLineOptions = commandLineOptionsOf({
      invocation: { options },
      selectedRuleIds: [noClassAuthoring],
    });

    expect(commandLineOptions).toEqual([{ option, ruleIds: [noClassAuthoring], effect: WEAKENS }]);
  });

  it("does not report --suppress-rule naming a rule id that only extends a selected one", () => {
    const commandLineOptions = commandLineOptionsOf({
      invocation: { options: ["--suppress-rule", "hone/no-class-authoring-x"] },
      selectedRuleIds: [noClassAuthoring],
    });

    expect(commandLineOptions).toEqual([]);
  });

  it.each([
    { options: ["--suppress-all"], option: "--suppress-all", effect: WEAKENS },
    {
      options: ["--ignore-pattern", "dist/**"],
      option: "--ignore-pattern dist/**",
      effect: { kind: "ignores-pattern", pattern: "dist/**" },
    },
    {
      options: ["--ignore-pattern=dist/**"],
      option: "--ignore-pattern=dist/**",
      effect: { kind: "ignores-pattern", pattern: "dist/**" },
    },
    {
      options: ["-c", "alt.config.mjs"],
      option: "-c alt.config.mjs",
      effect: { kind: "names-config", config: "alt.config.mjs" },
    },
    {
      options: ["--config", "alt.config.mjs"],
      option: "--config alt.config.mjs",
      effect: { kind: "names-config", config: "alt.config.mjs" },
    },
    {
      options: ["--config=alt.config.mjs"],
      option: "--config=alt.config.mjs",
      effect: { kind: "names-config", config: "alt.config.mjs" },
    },
    { options: ["--no-config-lookup"], option: "--no-config-lookup", effect: WEAKENS },
    { options: ["--parser", "espree"], option: "--parser espree", effect: WEAKENS },
    {
      options: ["--parser-options", "ecmaVersion:2020"],
      option: "--parser-options ecmaVersion:2020",
      effect: WEAKENS,
    },
    { options: ["--plugin", "local"], option: "--plugin local", effect: WEAKENS },
  ])(
    "reports $option for every selected rule id, with the effect it is judged by",
    ({ options, option, effect }) => {
      const commandLineOptions = commandLineOptionsOf({
        invocation: { options: ["src", ...options] },
        selectedRuleIds: [noClassAuthoring, "probe-lint/no-tmp-files"],
      });

      expect(commandLineOptions).toEqual([
        { option, ruleIds: [noClassAuthoring, "probe-lint/no-tmp-files"], effect },
      ]);
    },
  );

  it.each([
    {
      options: ["-c=alt.config.mjs"],
      option: "-c=alt.config.mjs",
      effect: { kind: "names-config", config: "alt.config.mjs" },
    },
    { options: ["--parser=espree"], option: "--parser=espree", effect: WEAKENS },
    {
      options: ["--parser-options=ecmaVersion:2020"],
      option: "--parser-options=ecmaVersion:2020",
      effect: WEAKENS,
    },
    { options: ["--plugin=local"], option: "--plugin=local", effect: WEAKENS },
  ])(
    "reports the = form $option for every selected rule id, with the effect it is judged by",
    ({ options, option, effect }) => {
      const commandLineOptions = commandLineOptionsOf({
        invocation: { options },
        selectedRuleIds: [noClassAuthoring, "probe-lint/no-tmp-files"],
      });

      expect(commandLineOptions).toEqual([
        { option, ruleIds: [noClassAuthoring, "probe-lint/no-tmp-files"], effect },
      ]);
    },
  );
});

describe("suppressionsLocationValuesOf", () => {
  it("reads --suppressions-location in space form", () => {
    const suppressionsLocationValues = suppressionsLocationValuesOf({
      invocation: { options: ["src", "--suppressions-location", "lint-suppressions.json"] },
    });

    expect(suppressionsLocationValues).toEqual(["lint-suppressions.json"]);
  });

  it("reads --suppressions-location in = form", () => {
    const suppressionsLocationValues = suppressionsLocationValuesOf({
      invocation: { options: ["--suppressions-location=lint-suppressions.json", "src"] },
    });

    expect(suppressionsLocationValues).toEqual(["lint-suppressions.json"]);
  });

  it("reads nothing from an invocation with no --suppressions-location", () => {
    const suppressionsLocationValues = suppressionsLocationValuesOf({
      invocation: { options: ["src", "--quiet"] },
    });

    expect(suppressionsLocationValues).toEqual([]);
  });
});

const SETTLED: Settlement = { kind: "settled" };

const UNRESOLVED: Settlement = { kind: "unresolved" };

const afterAnotherCommand = (invocation: string): Settlement => ({
  kind: "not-plain",
  reason: { kind: "after-another-command", invocation },
});

const wrappedBy = (wrapper: string): Settlement => ({
  kind: "not-plain",
  reason: { kind: "wrapped", wrapper },
});

describe("mapScriptsToScan, whether the script's own folder settles an option's effect", () => {
  it.each<{
    readonly script: string;
    readonly effect: OptionEffect;
    readonly option: string;
    readonly settlement: Settlement;
  }>([
    {
      script: "eslint --ignore-pattern 'legacy/**' .",
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      option: "--ignore-pattern legacy/**",
      settlement: SETTLED,
    },
    {
      script: "eslint -c eslint.config.mjs src",
      effect: { kind: "names-config", config: "eslint.config.mjs" },
      option: "-c eslint.config.mjs",
      settlement: SETTLED,
    },
    {
      script: "pnpm exec eslint --ignore-pattern 'legacy/**' src",
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      option: "--ignore-pattern legacy/**",
      settlement: SETTLED,
    },
    {
      script: "pnpm exec eslint -c eslint.config.mjs .",
      effect: { kind: "names-config", config: "eslint.config.mjs" },
      option: "-c eslint.config.mjs",
      settlement: SETTLED,
    },
    {
      script: "npx eslint --ignore-pattern dist --cache .",
      effect: { kind: "ignores-pattern", pattern: "dist" },
      option: "--ignore-pattern dist",
      settlement: SETTLED,
    },
    {
      script: "yarn eslint -c eslint.config.mjs .",
      effect: { kind: "names-config", config: "eslint.config.mjs" },
      option: "-c eslint.config.mjs",
      settlement: SETTLED,
    },
    {
      script: "npm exec -- eslint -c eslint.config.mjs .",
      effect: { kind: "names-config", config: "eslint.config.mjs" },
      option: "-c eslint.config.mjs",
      settlement: SETTLED,
    },
    {
      script: "TIMING=1 eslint -c eslint.config.mjs .",
      effect: { kind: "names-config", config: "eslint.config.mjs" },
      option: "-c eslint.config.mjs",
      settlement: SETTLED,
    },
    {
      script: "cross-env NODE_OPTIONS=--max-old-space-size=4096 eslint --ignore-pattern dist .",
      effect: { kind: "ignores-pattern", pattern: "dist" },
      option: "--ignore-pattern dist",
      settlement: SETTLED,
    },
    {
      script: "pnpm exec cross-env TIMING=1 NODE_ENV=ci eslint -c eslint.config.mjs .",
      effect: { kind: "names-config", config: "eslint.config.mjs" },
      option: "-c eslint.config.mjs",
      settlement: SETTLED,
    },
    {
      script: "tsc && eslint -c eslint.config.mjs .",
      effect: { kind: "names-config", config: "eslint.config.mjs" },
      option: "-c eslint.config.mjs",
      settlement: afterAnotherCommand("eslint -c eslint.config.mjs ."),
    },
    {
      script: "tsc && TIMING=1 eslint -c eslint.config.mjs .",
      effect: { kind: "names-config", config: "eslint.config.mjs" },
      option: "-c eslint.config.mjs",
      settlement: afterAnotherCommand("TIMING=1 eslint -c eslint.config.mjs ."),
    },
    {
      script: "cd src && eslint --ignore-pattern 'legacy/**' .",
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      option: "--ignore-pattern legacy/**",
      settlement: afterAnotherCommand("eslint --ignore-pattern 'legacy/**' ."),
    },
    {
      script: "(cd src && eslint --ignore-pattern 'legacy/**' .)",
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      option: "--ignore-pattern legacy/**",
      settlement: afterAnotherCommand("eslint --ignore-pattern 'legacy/**' ."),
    },
    {
      script: "pushd src; eslint --ignore-pattern 'legacy/**' .",
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      option: "--ignore-pattern legacy/**",
      settlement: afterAnotherCommand("eslint --ignore-pattern 'legacy/**' ."),
    },
    {
      script: "npx -y eslint --ignore-pattern dist .",
      effect: { kind: "ignores-pattern", pattern: "dist" },
      option: "--ignore-pattern dist",
      settlement: wrappedBy("-y"),
    },
    {
      script: "env --chdir=src eslint --ignore-pattern 'legacy/**' .",
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      option: "--ignore-pattern legacy/**",
      settlement: wrappedBy("env"),
    },
    {
      script: "ROOT=$PWD eslint -c eslint.config.mjs .",
      effect: { kind: "names-config", config: "eslint.config.mjs" },
      option: "-c eslint.config.mjs",
      settlement: wrappedBy("ROOT=$PWD"),
    },
    {
      script: "pnpm -C src exec eslint --ignore-pattern 'legacy/**' .",
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      option: "--ignore-pattern legacy/**",
      settlement: wrappedBy("-C"),
    },
    {
      script: "npm --prefix=src exec eslint --ignore-pattern 'legacy/**' .",
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      option: "--ignore-pattern legacy/**",
      settlement: wrappedBy("--prefix=src"),
    },
    {
      script: "pnpm --filter web exec eslint --ignore-pattern 'legacy/**' .",
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      option: "--ignore-pattern legacy/**",
      settlement: wrappedBy("--filter"),
    },
    {
      script: "cross-env NODE_ENV=$MODE eslint -c eslint.config.mjs .",
      effect: { kind: "names-config", config: "eslint.config.mjs" },
      option: "-c eslint.config.mjs",
      settlement: wrappedBy("NODE_ENV=$MODE"),
    },
    {
      script: "cross-env pnpm exec eslint -c eslint.config.mjs .",
      effect: { kind: "names-config", config: "eslint.config.mjs" },
      option: "-c eslint.config.mjs",
      settlement: wrappedBy("cross-env"),
    },
    {
      script: "tsc && env eslint -c eslint.config.mjs .",
      effect: { kind: "names-config", config: "eslint.config.mjs" },
      option: "-c eslint.config.mjs",
      settlement: wrappedBy("env"),
    },
    {
      script: 'eslint --ignore-pattern "$LEGACY" .',
      effect: { kind: "ignores-pattern", pattern: "$LEGACY" },
      option: "--ignore-pattern $LEGACY",
      settlement: UNRESOLVED,
    },
    {
      script: "eslint --ignore-pattern `cat legacy.txt` .",
      effect: { kind: "ignores-pattern", pattern: "`cat" },
      option: "--ignore-pattern `cat",
      settlement: UNRESOLVED,
    },
    {
      script: "eslint --ignore-pattern '$LEGACY' .",
      effect: { kind: "ignores-pattern", pattern: "$LEGACY" },
      option: "--ignore-pattern $LEGACY",
      settlement: UNRESOLVED,
    },
    {
      script: "eslint --ignore-pattern legacy/** .",
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      option: "--ignore-pattern legacy/**",
      settlement: UNRESOLVED,
    },
    {
      script: "eslint --ignore-pattern 'legacy/**' ..",
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      option: "--ignore-pattern legacy/**",
      settlement: UNRESOLVED,
    },
    {
      script: "eslint --ignore-pattern '../legacy/**' .",
      effect: { kind: "ignores-pattern", pattern: "../legacy/**" },
      option: "--ignore-pattern ../legacy/**",
      settlement: UNRESOLVED,
    },
    {
      script: "eslint --ignore-pattern 'legacy/**' /repo/src",
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      option: "--ignore-pattern legacy/**",
      settlement: UNRESOLVED,
    },
    {
      script: "eslint --ignore-pattern 'legacy/**' ~/src",
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      option: "--ignore-pattern legacy/**",
      settlement: UNRESOLVED,
    },
  ])(
    "marks the option in $script as $settlement.kind",
    ({ script, effect, option, settlement }) => {
      const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
      assert(rootPackageJson.outcome === "ok");

      const scanned = mapScriptsToScan({
        path: rootPackageJson.value,
        scripts: { lint: script },
        selectedRules: [
          { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
        ],
      });

      expect(scanned).toEqual({
        outcome: "ok",
        value: {
          scriptOptions: [
            {
              command: "eslint",
              effect,
              exceptions: [
                {
                  kind: "command-line-option",
                  check: "authored-class-or-this#class-keyword",
                  location: "package.json",
                  script: "lint",
                  option,
                },
              ],
              location: "package.json",
              settlement,
            },
          ],
          suppressionsLocations: [],
          unreadableScripts: [],
        },
      });
    },
  );
});

describe("mapScriptsToScan over a package.json's scripts", () => {
  it("finds nothing in a package.json with no scripts", () => {
    const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
    assert(rootPackageJson.outcome === "ok");

    const scanned = mapScriptsToScan({
      path: rootPackageJson.value,
      scripts: {},
      selectedRules: [
        { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
      ],
    });

    expect(scanned).toEqual({
      outcome: "ok",
      value: { scriptOptions: [], suppressionsLocations: [], unreadableScripts: [] },
    });
  });

  it.each([
    { script: "echo don't stop" },
    { script: "echo don\\'t stop" },
    { script: `prettier --write "src` },
  ])("passes over $script, whose quotes do not pair and which names no ESLint", ({ script }) => {
    const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
    assert(rootPackageJson.outcome === "ok");

    const scanned = mapScriptsToScan({
      path: rootPackageJson.value,
      scripts: { say: script },
      selectedRules: [
        { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
      ],
    });

    expect(scanned).toEqual({
      outcome: "ok",
      value: { scriptOptions: [], suppressionsLocations: [], unreadableScripts: [] },
    });
  });

  it.each([
    { script: "eslint --rule 'x: off", command: "eslint" },
    { script: "tsc && ./node_modules/.bin/eslint 'src", command: "./node_modules/.bin/eslint" },
    { script: `pnpm exec "eslint@9 src`, command: "eslint@9" },
  ])(
    "reports $script, whose quotes do not pair, as unreadable to $command once per selected check",
    ({ script, command }) => {
      const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
      assert(rootPackageJson.outcome === "ok");

      const scanned = mapScriptsToScan({
        path: rootPackageJson.value,
        scripts: { "lint:strict": script },
        selectedRules: [
          { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
          {
            ruleId: "probe-lint/no-tmp-files",
            subject: { check: "temporary-file-probe#tmp-file" },
          },
        ],
      });

      expect(scanned).toEqual({
        outcome: "ok",
        value: {
          scriptOptions: [],
          suppressionsLocations: [],
          unreadableScripts: [
            {
              command,
              form: "shell-syntax",
              exceptions: [
                {
                  kind: "command-line-option",
                  check: "authored-class-or-this#class-keyword",
                  location: "package.json",
                  script: "lint:strict",
                  option: script,
                },
                {
                  kind: "command-line-option",
                  check: "temporary-file-probe#tmp-file",
                  location: "package.json",
                  script: "lint:strict",
                  option: script,
                },
              ],
            },
          ],
        },
      });
    },
  );

  it("still reads the other scripts of a package.json holding an unreadable one", () => {
    const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
    assert(rootPackageJson.outcome === "ok");

    const scanned = mapScriptsToScan({
      path: rootPackageJson.value,
      scripts: { say: "echo don't stop", lint: "eslint --suppress-all src" },
      selectedRules: [
        { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
      ],
    });

    expect(scanned).toEqual({
      outcome: "ok",
      value: {
        scriptOptions: [
          {
            location: "package.json",
            effect: WEAKENS,
            settlement: SETTLED,
            command: "eslint",
            exceptions: [
              {
                kind: "command-line-option",
                check: "authored-class-or-this#class-keyword",
                location: "package.json",
                script: "lint",
                option: "--suppress-all",
              },
            ],
          },
        ],
        suppressionsLocations: [],
        unreadableScripts: [],
      },
    });
  });

  it("does not report a --rule for a rule id that merely extends a selected one", () => {
    const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
    assert(rootPackageJson.outcome === "ok");

    const scanned = mapScriptsToScan({
      path: rootPackageJson.value,
      scripts: { lint: "eslint --rule 'hone/no-class-authoring-x: off' src" },
      selectedRules: [
        { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
      ],
    });

    expect(scanned).toEqual({
      outcome: "ok",
      value: { scriptOptions: [], suppressionsLocations: [], unreadableScripts: [] },
    });
  });

  it("reports an every-check option once per selected check", () => {
    const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
    assert(rootPackageJson.outcome === "ok");

    const scanned = mapScriptsToScan({
      path: rootPackageJson.value,
      scripts: { lint: "eslint -c alt.config.mjs src" },
      selectedRules: [
        { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
        { ruleId: "probe-lint/no-tmp-files", subject: { check: "temporary-file-probe#tmp-file" } },
      ],
    });

    expect(scanned).toEqual({
      outcome: "ok",
      value: {
        scriptOptions: [
          {
            location: "package.json",
            effect: { kind: "names-config", config: "alt.config.mjs" },
            settlement: SETTLED,
            command: "eslint",
            exceptions: [
              {
                kind: "command-line-option",
                check: "authored-class-or-this#class-keyword",
                location: "package.json",
                script: "lint",
                option: "-c alt.config.mjs",
              },
              {
                kind: "command-line-option",
                check: "temporary-file-probe#tmp-file",
                location: "package.json",
                script: "lint",
                option: "-c alt.config.mjs",
              },
            ],
          },
        ],
        suppressionsLocations: [],
        unreadableScripts: [],
      },
    });
  });

  it("ignores an option outside a recognised ESLint invocation", () => {
    const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
    assert(rootPackageJson.outcome === "ok");

    const scanned = mapScriptsToScan({
      path: rootPackageJson.value,
      scripts: { format: "prettier --config .prettierrc --ignore-pattern dist ." },
      selectedRules: [
        { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
      ],
    });

    expect(scanned).toEqual({
      outcome: "ok",
      value: { scriptOptions: [], suppressionsLocations: [], unreadableScripts: [] },
    });
  });

  it("reads --suppressions-location in space and = forms from a root package.json", () => {
    const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
    assert(rootPackageJson.outcome === "ok");

    const scanned = mapScriptsToScan({
      path: rootPackageJson.value,
      scripts: {
        lint: "eslint --suppressions-location lint-suppressions.json src",
        "lint:ci": "eslint --suppressions-location=ci/suppressions.json src",
      },
      selectedRules: [
        { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
      ],
    });

    expect(scanned).toEqual({
      outcome: "ok",
      value: {
        scriptOptions: [],
        suppressionsLocations: [
          { location: "lint-suppressions.json", script: "lint" },
          { location: "ci/suppressions.json", script: "lint:ci" },
        ],
        unreadableScripts: [],
      },
    });
  });

  it("resolves a nested script's --suppressions-location ../x against the declaring package.json's directory", () => {
    const nestedPackageJson = createRepoPath("packages/a/package.json");
    assert(nestedPackageJson.outcome === "ok");

    const scanned = mapScriptsToScan({
      path: nestedPackageJson.value,
      scripts: { lint: "eslint --suppressions-location ../x/suppressions.json src" },
      selectedRules: [
        { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
      ],
    });

    expect(scanned).toEqual({
      outcome: "ok",
      value: {
        scriptOptions: [],
        suppressionsLocations: [{ location: "packages/x/suppressions.json", script: "lint" }],
        unreadableScripts: [],
      },
    });
  });
});

describe("mapScriptsToScan", () => {
  it("credits a script option to the named check whose rule it disables", () => {
    const rootPackageJson = createRepoPath(ROOT_PACKAGE_JSON);
    assert(rootPackageJson.outcome === "ok");

    const scanned = mapScriptsToScan({
      path: rootPackageJson.value,
      scripts: { lint: "eslint --rule 'hone/no-class-authoring: off'" },
      selectedRules: [
        { ruleId: noClassAuthoring, subject: { check: "authored-class-or-this#class-keyword" } },
      ],
    });

    expect(scanned).toEqual({
      outcome: "ok",
      value: {
        scriptOptions: [
          {
            command: "eslint",
            effect: WEAKENS,
            location: "package.json",
            settlement: SETTLED,
            exceptions: [
              {
                kind: "command-line-option",
                check: "authored-class-or-this#class-keyword",
                location: "package.json",
                script: "lint",
                option: "--rule hone/no-class-authoring: off",
              },
            ],
          },
        ],
        suppressionsLocations: [],
        unreadableScripts: [],
      },
    });
  });
});
