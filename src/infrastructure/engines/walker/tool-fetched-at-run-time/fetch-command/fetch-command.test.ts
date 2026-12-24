import { assert, describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { observeWalkerFile } from "../../runner/observe-walker-file.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./fetch-command.ts";

const MANIFEST = repoPathSchema.parse("packages/orders/package.json");
const WORKFLOW = repoPathSchema.parse(".github/workflows/ci.yml");
const SHELL = repoPathSchema.parse("delivery/check.sh");
const ADDRESS = "tool-fetched-at-run-time#fetch-command";

describe("fetch-command", () => {
  it.each([
    {
      name: "reports fetches in GitLab script list items and skips variable assignments",
      file: repoPathSchema.parse(".gitlab-ci.yml"),
      source:
        "build:\n  script:\n    - PNPX=1\n    - NPX=1\n    - BUNX=1\n    - pnpx some-tool\n    - npx another-tool",
      expected: [
        {
          file: repoPathSchema.parse(".gitlab-ci.yml"),
          check: ADDRESS,
          anchor: { line: 6, column: 0 },
          snippet: "- pnpx some-tool",
        },
        {
          file: repoPathSchema.parse(".gitlab-ci.yml"),
          check: ADDRESS,
          anchor: { line: 7, column: 0 },
          snippet: "- npx another-tool",
        },
      ],
    },
    {
      name: "reports a fetch command in a package script",
      file: MANIFEST,
      source: '{\n  "private": true,\n  "scripts": {\n    "check": "pnpm dlx some-tool"\n  }\n}',
      expected: [
        {
          file: MANIFEST,
          check: ADDRESS,
          anchor: { line: 4, column: 4 },
          snippet: '"check": "pnpm dlx some-tool"',
        },
      ],
    },
    {
      name: "ignores GitLab metadata and matches whole shell command names",
      file: repoPathSchema.parse(".gitlab-ci.yml"),
      source:
        "build:\n  before_script: npx setup\n  needs:\n    - npx-cache\n  script:\n  - npx-cache local\n  - pnpx some-tool\n  variables:\n    PNPX: 1\n  after_script:\n    - |\n      npx cleanup\n  hooks:\n    pre_get_sources_script:\n      - npx prepare",
      expected: [
        {
          file: repoPathSchema.parse(".gitlab-ci.yml"),
          check: ADDRESS,
          anchor: { line: 2, column: 0 },
          snippet: "before_script: npx setup",
        },
        {
          file: repoPathSchema.parse(".gitlab-ci.yml"),
          check: ADDRESS,
          anchor: { line: 7, column: 0 },
          snippet: "- pnpx some-tool",
        },
        {
          file: repoPathSchema.parse(".gitlab-ci.yml"),
          check: ADDRESS,
          anchor: { line: 12, column: 0 },
          snippet: "npx cleanup",
        },
        {
          file: repoPathSchema.parse(".gitlab-ci.yml"),
          check: ADDRESS,
          anchor: { line: 15, column: 0 },
          snippet: "- npx prepare",
        },
      ],
    },
    {
      name: "reports Windows launchers with command extensions and quoting",
      file: repoPathSchema.parse("delivery/run.cmd"),
      source: 'npx.cmd tool\ncall "pnpx.cmd" "other-tool"\n"bunx" tool\nnpx-cache.cmd tool',
      expected: [
        {
          file: repoPathSchema.parse("delivery/run.cmd"),
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "npx.cmd tool",
        },
        {
          file: repoPathSchema.parse("delivery/run.cmd"),
          check: ADDRESS,
          anchor: { line: 2, column: 0 },
          snippet: 'call "pnpx.cmd" "other-tool"',
        },
        {
          file: repoPathSchema.parse("delivery/run.cmd"),
          check: ADDRESS,
          anchor: { line: 3, column: 0 },
          snippet: '"bunx" tool',
        },
      ],
    },
    {
      name: "reports quoted GitLab launchers and script keys inside YAML sequences",
      file: repoPathSchema.parse(".gitlab-ci.yml"),
      source: 'build:\n  script:\n    - "npx.cmd" "tool"\n  commands:\n    - script: npx next-tool',
      expected: [
        {
          file: repoPathSchema.parse(".gitlab-ci.yml"),
          check: ADDRESS,
          anchor: { line: 3, column: 0 },
          snippet: '- "npx.cmd" "tool"',
        },
        {
          file: repoPathSchema.parse(".gitlab-ci.yml"),
          check: ADDRESS,
          anchor: { line: 5, column: 0 },
          snippet: "- script: npx next-tool",
        },
      ],
    },
    {
      name: "preserves quoted command tokens inside a workflow run block",
      file: WORKFLOW,
      source: '- run: |\n    "npx" "tool"\n    "npx other-tool"\n- run: \'npx inline-tool\'',
      expected: [
        { file: WORKFLOW, check: ADDRESS, anchor: { line: 2, column: 0 }, snippet: '"npx" "tool"' },
        {
          file: WORKFLOW,
          check: ADDRESS,
          anchor: { line: 4, column: 0 },
          snippet: "- run: 'npx inline-tool'",
        },
      ],
    },
    {
      name: "follows GitLab script aliases and keeps anchored metadata outside command scanning",
      file: repoPathSchema.parse(".gitlab-ci.yml"),
      source:
        ".install: &install\n  - npx setup-tool\n.unused: &unused\n  - pnpx unrelated\nbuild:\n  variables:\n    script: bunx a-variable\n  script:\n    - *install",
      expected: [
        {
          file: repoPathSchema.parse(".gitlab-ci.yml"),
          check: ADDRESS,
          anchor: { line: 2, column: 0 },
          snippet: "- npx setup-tool",
        },
      ],
    },
    {
      name: "reports quoted scalar commands before an inline workflow comment",
      file: WORKFLOW,
      source: "- run: \"npx double-quoted\" # note\n- run: 'pnpx single-quoted' # note",
      expected: [
        {
          file: WORKFLOW,
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: '- run: "npx double-quoted" # note',
        },
        {
          file: WORKFLOW,
          check: ADDRESS,
          anchor: { line: 2, column: 0 },
          snippet: "- run: 'pnpx single-quoted' # note",
        },
      ],
    },
    {
      name: "reports GitLab flow scripts and quoted list commands with an inline comment",
      file: repoPathSchema.parse(".gitlab-ci.yml"),
      source:
        'build:\n  before_script: [echo setup, pnpx prepare]\n  script:\n    - "npx quoted" # note\n  after_script: ["echo a,b", "bunx cleanup"] # note',
      expected: [
        {
          file: repoPathSchema.parse(".gitlab-ci.yml"),
          check: ADDRESS,
          anchor: { line: 2, column: 0 },
          snippet: "before_script: [echo setup, pnpx prepare]",
        },
        {
          file: repoPathSchema.parse(".gitlab-ci.yml"),
          check: ADDRESS,
          anchor: { line: 4, column: 0 },
          snippet: '- "npx quoted" # note',
        },
        {
          file: repoPathSchema.parse(".gitlab-ci.yml"),
          check: ADDRESS,
          anchor: { line: 5, column: 0 },
          snippet: 'after_script: ["echo a,b", "bunx cleanup"] # note',
        },
      ],
    },
    {
      name: "passes a local script",
      file: MANIFEST,
      source:
        '{ "private": true, "dependencies": { "some-tool": "1.2.3", "other-tool": "npm:@scope/tool@4.5.6" }, "scripts": { "check": "pnpm run lint" } }',
      expected: [],
    },
    {
      name: "reports an inline download command in a workflow",
      file: WORKFLOW,
      source: "- uses: actions/checkout@v4\n  node-version: lts\n- run: npx some-tool",
      expected: [
        {
          file: WORKFLOW,
          check: ADDRESS,
          anchor: { line: 3, column: 0 },
          snippet: "- run: npx some-tool",
        },
      ],
    },
    {
      name: "reports an installer downloaded into a shell pipeline",
      file: SHELL,
      source: "curl -fsSL https://example.test/setup | sh\npnpm run check",
      expected: [
        {
          file: SHELL,
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "curl -fsSL https://example.test/setup | sh",
        },
      ],
    },
    {
      name: "reports pnpx on its line inside a workflow run block",
      file: WORKFLOW,
      source: "- run: |\n    pnpm run check\n    # pnpx skipped-tool\n    pnpx some-tool\n",
      expected: [
        {
          file: WORKFLOW,
          check: ADDRESS,
          anchor: { line: 4, column: 0 },
          snippet: "pnpx some-tool",
        },
      ],
    },
    {
      name: "passes a workflow run block using local tools",
      file: WORKFLOW,
      source: "- run: |\n    pnpm exec vitest run\n    pnpm run lint\n",
      expected: [],
    },
  ])("$name", async ({ file, source, expected }) => {
    const binding: CheckBinding = {
      address: ADDRESS,
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/tool-fetched-at-run-time/fetch-command",
      settingValues: {},
      edition: FIRST_EDITION,
      settings: { module: "fetch-command.ts" },
    };
    const loadedParse = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loadedParse.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: {
        files: [file],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [
        {
          modulePath: "/install/walker/tool-fetched-at-run-time/fetch-command/fetch-command.ts",
          bindings: [binding],
          check: prepared.value,
        },
      ],
      parse: loadedParse.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual(expected);
  });
});
