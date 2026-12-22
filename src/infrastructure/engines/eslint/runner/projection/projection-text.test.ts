import { assert, describe, expect, it } from "vitest";

import type { OffBlock } from "../../../../../application/ports/engine/projection-steps.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { type ProjectedPiece, createProjectionText } from "./projection-text.ts";

const NAMESPACE_PLUGIN_IMPORT = "@hailstails/hone/namespace-plugin";

const createCd14piece = (): ProjectedPiece => ({
  pluginNamespace: "hone",
  pluginImports: [
    "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts",
  ],
  pluginRules: [{ rule: "no-class-authoring", source: 0 }],
  rules: [{ ruleId: "hone/no-class-authoring", options: [] }],
});

const createProbepiece = (): ProjectedPiece => ({
  pluginNamespace: "custom-lint",
  pluginImports: ["../team-rules/mechanisms/eslint/PD-1/plugin.ts"],
  pluginRules: [{ rule: "no-tmp-files", source: 0 }],
  rules: [{ ruleId: "custom-lint/no-tmp-files", options: [] }],
});

describe("createProjectionText", () => {
  it("writes the piece blocks, then each off block in the order given", () => {
    const cd14piece = createCd14piece();
    const files = everyOk({ entries: ["src/b.ts", "src/a.ts"] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [b, a] = files.value;
    const offBlocks: readonly OffBlock[] = [
      {
        category: "file-records",
        label: "CD-14#second",
        ruleIds: ["hone/no-class-authoring"],
        scope: { kind: "files", files: [b] },
      },
      {
        category: "file-records",
        label: "CD-14#first",
        ruleIds: ["hone/no-class-authoring"],
        scope: { kind: "files", files: [a] },
      },
    ];

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece],
      offBlocks,
    });

    expect(text)
      .toBe(`import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/CD-14#second",
    files: [
      "src/b.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
  {
    name: "hone-core/file-records/CD-14#first",
    files: [
      "src/a.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`);
  });

  it("orders the piece blocks by namespace whatever order the pieces arrive in", () => {
    const cd14piece = createCd14piece();
    const probepiece = createProbepiece();

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece, probepiece],
      offBlocks: [],
    });

    expect(text).toBe(`import piece0 from "../team-rules/mechanisms/eslint/PD-1/plugin.ts";
import piece1 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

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
    const cd14piece = createCd14piece();

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece],
      offBlocks: [],
    });

    expect(text)
      .toBe(`import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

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
    const cd14piece = createCd14piece();

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [
        {
          ...cd14piece,
          rules: [{ ruleId: "hone/no-class-authoring", options: [{ max: 2 }] }],
        },
      ],
      offBlocks: [],
    });

    expect(text)
      .toBe(`import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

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
    const cd14piece = createCd14piece();
    const piece: ProjectedPiece = {
      ...cd14piece,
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
    plugins: { "hone": piece0_create({ namespace: "hone", rules: { "no-class-authoring": piece0_0.rules["no-class-authoring"], "no-for-of": piece0_1.rules["no-for-of"] } }) },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`);
  });

  it("lists the files of a files block as given, each as an escaped glob path", () => {
    const cd14piece = createCd14piece();
    const files = everyOk({
      entries: ["src/B.ts", "route/[id].ts", "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const offBlocks: readonly OffBlock[] = [
      {
        category: "file-records",
        label: "CD-14#class-syntax",
        ruleIds: ["hone/no-class-authoring"],
        scope: { kind: "files", files: files.value },
      },
    ];

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece],
      offBlocks,
    });

    expect(text)
      .toBe(`import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/CD-14#class-syntax",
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
    const cd14piece = createCd14piece();
    const offBlocks: readonly OffBlock[] = [
      {
        category: "clause-wide-carve-out",
        label: "CD-14#class-syntax",
        ruleIds: ["hone/no-class-authoring"],
        scope: { kind: "every-file" },
      },
    ];

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece],
      offBlocks,
    });

    expect(text)
      .toBe(`import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/clause-wide-carve-out/CD-14#class-syntax",
    rules: { "hone/no-class-authoring": "off" },
  },
];
`);
  });

  it("orders the piece blocks by code unit, so a capitalised namespace precedes a lower-case one", () => {
    const cd14piece = createCd14piece();
    const capitalisedPiece: ProjectedPiece = {
      ...createProbepiece(),
      pluginNamespace: "Zeta-lint",
      rules: [{ ruleId: "Zeta-lint/no-tmp-files", options: [] }],
    };

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece, capitalisedPiece],
      offBlocks: [],
    });

    expect(text).toBe(`import piece0 from "../team-rules/mechanisms/eslint/PD-1/plugin.ts";
import piece1 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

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
    const cd14piece = createCd14piece();
    const probepiece = createProbepiece();
    const a = createRepoPath("src/a.ts");
    assert(a.outcome === "ok");
    const offBlocks: readonly OffBlock[] = [
      {
        category: "file-records",
        label: "CD-14#class-syntax, probe/PD-1#no-tmp-files",
        ruleIds: ["hone/a-rule", "hone/B-rule"],
        scope: { kind: "files", files: [a.value] },
      },
    ];

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece, probepiece],
      offBlocks,
    });

    expect(text).toBe(`import piece0 from "../team-rules/mechanisms/eslint/PD-1/plugin.ts";
import piece1 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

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
    name: "hone-core/file-records/CD-14#class-syntax, probe/PD-1#no-tmp-files",
    files: [
      "src/a.ts",
    ],
    rules: { "hone/B-rule": "off", "hone/a-rule": "off" },
  },
];
`);
  });

  it("writes an off block with no rule ids as an empty rules line", () => {
    const cd14piece = createCd14piece();
    const offBlocks: readonly OffBlock[] = [
      {
        category: "clause-wide-carve-out",
        label: "CD-14#class-syntax",
        ruleIds: [],
        scope: { kind: "every-file" },
      },
    ];

    const text = createProjectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece],
      offBlocks,
    });

    expect(text)
      .toBe(`import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/clause-wide-carve-out/CD-14#class-syntax",
    rules: {  },
  },
];
`);
  });
});
