import { assert, describe, expect, it } from "vitest";

import type { OffBlock } from "../../../../../application/ports/engine/projection-steps.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { type ProjectedPiece, createProjectionText } from "./projection-text.ts";

const NAMESPACE_PLUGIN_IMPORT = "@hailstails/hone/namespace-plugin";

const createClassAuthoringPiece = (): ProjectedPiece => ({
  pluginNamespace: "hone",
  pluginImports: [
    "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
  ],
  pluginRules: [{ rule: "no-class-authoring", source: 0 }],
  rules: [{ ruleId: "hone/no-class-authoring", options: [] }],
});

const createProbepiece = (): ProjectedPiece => ({
  pluginNamespace: "custom-lint",
  pluginImports: ["../team-rules/engines/eslint/debug-call/console-call/plugin.ts"],
  pluginRules: [{ rule: "no-tmp-files", source: 0 }],
  rules: [{ ruleId: "custom-lint/no-tmp-files", options: [] }],
});

describe("createProjectionText", () => {
  it("writes the piece blocks, then each off block in the order given", () => {
    const classAuthoringPiece = createClassAuthoringPiece();
    const b = createRepoPath("src/b.ts");
    assert(b.outcome === "ok");
    const a = createRepoPath("src/a.ts");
    assert(a.outcome === "ok");
    const offBlocks: readonly OffBlock[] = [
      {
        category: "file-records",
        label: "authored-class-or-this#static-members-only",
        ruleIds: ["hone/no-class-authoring"],
        scope: { kind: "files", files: [b.value] },
      },
      {
        category: "file-records",
        label: "authored-class-or-this#class-keyword",
        ruleIds: ["hone/no-class-authoring"],
        scope: { kind: "files", files: [a.value] },
      },
    ];

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [classAuthoringPiece],
      offBlocks,
    });

    expect(text)
      .toBe(`import piece0 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/authored-class-or-this#static-members-only",
    files: [
      "src/b.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
  {
    name: "hone-core/file-records/authored-class-or-this#class-keyword",
    files: [
      "src/a.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`);
  });

  it("orders the piece blocks by namespace whatever order the pieces arrive in", () => {
    const classAuthoringPiece = createClassAuthoringPiece();
    const probepiece = createProbepiece();

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [classAuthoringPiece, probepiece],
      offBlocks: [],
    });

    expect(text)
      .toBe(`import piece0 from "../team-rules/engines/eslint/debug-call/console-call/plugin.ts";
import piece1 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/custom-lint",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "custom-lint": piece0 },
    rules: { "custom-lint/no-tmp-files": "error" },
  },
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece1 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`);
  });

  it("holds only the enabling block when there are no off blocks", () => {
    const classAuthoringPiece = createClassAuthoringPiece();

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [classAuthoringPiece],
      offBlocks: [],
    });

    expect(text)
      .toBe(`import piece0 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`);
  });

  it("enables a rule with options as an error entry followed by those options", () => {
    const classAuthoringPiece = createClassAuthoringPiece();

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [
        {
          ...classAuthoringPiece,
          rules: [{ ruleId: "hone/no-class-authoring", options: [{ max: 2 }] }],
        },
      ],
      offBlocks: [],
    });

    expect(text)
      .toBe(`import piece0 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": ["error",{"max":2}] },
  },
];
`);
  });

  it("gives a namespace drawn from two modules the namespace plugin created from the rules of both", () => {
    const classAuthoringPiece = createClassAuthoringPiece();
    const piece: ProjectedPiece = {
      ...classAuthoringPiece,
      pluginImports: ["./tools/class.ts", "./tools/loops.ts"],
      pluginRules: [
        { rule: "no-class-authoring", source: 0 },
        { rule: "no-for-of", source: 1 },
      ],
    };

    const projection = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [piece],
      offBlocks: [],
    });

    expect(projection).toBe(`import piece0_create from "@hailstails/hone/namespace-plugin";
import piece0_0 from "./tools/class.ts";
import piece0_1 from "./tools/loops.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0_create({ namespace: "hone", plugins: [piece0_0, piece0_1], selected: {"no-class-authoring":0,"no-for-of":1} }) },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`);
  });

  it("lists the files of a files block as given, each as an escaped glob path", () => {
    const classAuthoringPiece = createClassAuthoringPiece();
    const files = everyOk({
      entries: ["src/B.ts", "route/[id].ts", "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const offBlocks: readonly OffBlock[] = [
      {
        category: "file-records",
        label: "authored-class-or-this#class-keyword",
        ruleIds: ["hone/no-class-authoring"],
        scope: { kind: "files", files: files.value },
      },
    ];

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [classAuthoringPiece],
      offBlocks,
    });

    expect(text)
      .toBe(`import piece0 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/authored-class-or-this#class-keyword",
    files: [
      "src/B.ts",
      "route/\\\\[id\\\\].ts",
      "src/a.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`);
  });

  it("gives an every-file block no files line", () => {
    const classAuthoringPiece = createClassAuthoringPiece();
    const offBlocks: readonly OffBlock[] = [
      {
        category: "repository-records",
        label: "authored-class-or-this#class-keyword",
        ruleIds: ["hone/no-class-authoring"],
        scope: { kind: "every-file" },
      },
    ];

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [classAuthoringPiece],
      offBlocks,
    });

    expect(text)
      .toBe(`import piece0 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/repository-records/authored-class-or-this#class-keyword",
    rules: { "hone/no-class-authoring": "off" },
  },
];
`);
  });

  it("orders the piece blocks by code unit, so a capitalised namespace precedes a lower-case one", () => {
    const classAuthoringPiece = createClassAuthoringPiece();
    const capitalisedPiece: ProjectedPiece = {
      ...createProbepiece(),
      pluginNamespace: "Zeta-lint",
      rules: [{ ruleId: "Zeta-lint/no-tmp-files", options: [] }],
    };

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [classAuthoringPiece, capitalisedPiece],
      offBlocks: [],
    });

    expect(text)
      .toBe(`import piece0 from "../team-rules/engines/eslint/debug-call/console-call/plugin.ts";
import piece1 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/Zeta-lint",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "Zeta-lint": piece0 },
    rules: { "Zeta-lint/no-tmp-files": "error" },
  },
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece1 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`);
  });

  it("turns off every rule id of a block, ordered by code unit, in one rules line", () => {
    const classAuthoringPiece = createClassAuthoringPiece();
    const probepiece = createProbepiece();
    const a = createRepoPath("src/a.ts");
    assert(a.outcome === "ok");
    const offBlocks: readonly OffBlock[] = [
      {
        category: "file-records",
        label: "authored-class-or-this#class-keyword, probe/PD-1#no-tmp-files",
        ruleIds: ["hone/a-rule", "hone/B-rule"],
        scope: { kind: "files", files: [a.value] },
      },
    ];

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [classAuthoringPiece, probepiece],
      offBlocks,
    });

    expect(text)
      .toBe(`import piece0 from "../team-rules/engines/eslint/debug-call/console-call/plugin.ts";
import piece1 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/custom-lint",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "custom-lint": piece0 },
    rules: { "custom-lint/no-tmp-files": "error" },
  },
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece1 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/authored-class-or-this#class-keyword, probe/PD-1#no-tmp-files",
    files: [
      "src/a.ts",
    ],
    rules: { "hone/B-rule": "off", "hone/a-rule": "off" },
  },
];
`);
  });

  it("writes an off block with no rule ids as an empty rules line", () => {
    const classAuthoringPiece = createClassAuthoringPiece();
    const offBlocks: readonly OffBlock[] = [
      {
        category: "repository-records",
        label: "authored-class-or-this#class-keyword",
        ruleIds: [],
        scope: { kind: "every-file" },
      },
    ];

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [classAuthoringPiece],
      offBlocks,
    });

    expect(text)
      .toBe(`import piece0 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/repository-records/authored-class-or-this#class-keyword",
    rules: {  },
  },
];
`);
  });
});
