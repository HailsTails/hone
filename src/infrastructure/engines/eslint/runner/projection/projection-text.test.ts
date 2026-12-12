import { assert, describe, expect, it } from "vitest";

import type { ExceptionRecord } from "../../../../../domain/records/discipline-exceptions/exception-record.ts";
import type { VersionOneWhyChain } from "../../../../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { type ProjectedPiece, projectionText } from "./projection-text.ts";

const VERSION_ONE_CAUSAL_WHY_CHAIN: VersionOneWhyChain = {
  whys: [
    {
      why: "Why does the audit refuse tracker ids in carve-out names?",
      because:
        "The audit's name matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
      evidence: "tools/audit/name-matcher.ts:14",
    },
    {
      why: "Why does the name matcher accept only lowercase slugs?",
      because:
        "It was copied from the branch-name validator, which lowercases because git refs fold case on Windows.",
      evidence: "tools/git/branch-name.ts:8",
    },
    {
      why: "Why was the matcher copied from the branch-name validator?",
      because:
        "No shared slug type existed when the audit landed, so each tool wrote its own pattern.",
      evidence: "PR #212, merged 2026-07-02",
    },
    {
      why: "Why did no shared slug type exist when the audit landed?",
      because:
        "The values package that now holds RepoPath was split out two months after the audit.",
      evidence: "packages/values/package.json:3",
    },
    {
      why: "Why was the values package split out after the audit?",
      because:
        "The split waited on the monorepo move, which left older tools on their own patterns.",
      evidence: "docs/decisions/0007-monorepo.md:21",
    },
  ],
  rootCause:
    "Older tools still carry patterns written before the monorepo move gave them shared value types.",
  rootCheck:
    "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
  readback:
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
  owner: "capture 01a0b421",
};

const NAMESPACE_PLUGIN_IMPORT = "@hailstails/hone/namespace-plugin";

const eslint = "eslint" as const;
const audit = "walker" as const;

const createCd14piece = (request: { readonly classSyntax: ClauseAddress }): ProjectedPiece => ({
  pluginNamespace: "hone",
  pluginImports: [
    "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts",
  ],
  pluginRules: [{ rule: "no-class-authoring", source: 0 }],
  clauses: [{ address: request.classSyntax, ruleId: "hone/no-class-authoring", options: [] }],
});

const createProbepiece = (request: {
  readonly probeNoTmpFiles: ClauseAddress;
}): ProjectedPiece => ({
  pluginNamespace: "custom-lint",
  pluginImports: ["../team-rules/mechanisms/eslint/PD-1/plugin.ts"],
  pluginRules: [{ rule: "no-tmp-files", source: 0 }],
  clauses: [{ address: request.probeNoTmpFiles, ruleId: "custom-lint/no-tmp-files", options: [] }],
});

const createClasssyntaxlocation = (request: { readonly classSyntax: ClauseAddress }) =>
  ({
    kind: "authorised-location",
    provenance: {
      kind: "existing-authorisation",
      source:
        "fictional unit fixture mechanisms/eslint/runner/projection.test.ts#authorisedInB; not historical authorisation",
    },
    clause: request.classSyntax,
    mechanism: eslint,
    reason: "Structural location for the vendor adapter",
  }) satisfies Omit<Extract<ExceptionRecord, { kind: "authorised-location" }>, "file">;

const createClasssyntaxcarveout = (request: { readonly classSyntax: ClauseAddress }) =>
  ({
    kind: "file-carve-out",
    clause: request.classSyntax,
    mechanism: eslint,
    reason: "Inherited class awaiting paydown",
    whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
  }) satisfies Omit<Extract<ExceptionRecord, { kind: "file-carve-out" }>, "file">;

const createNotmpfileslocation = (request: { readonly probeNoTmpFiles: ClauseAddress }) =>
  ({
    kind: "authorised-location",
    provenance: {
      kind: "existing-authorisation",
      source:
        "fictional unit fixture mechanisms/eslint/runner/projection.test.ts#authorisedRoute; not historical authorisation",
    },
    clause: request.probeNoTmpFiles,
    mechanism: eslint,
    reason: "Route file named by the framework",
  }) satisfies Omit<Extract<ExceptionRecord, { kind: "authorised-location" }>, "file">;

const createClausewidenotmp = (request: {
  readonly probeNoTmpFiles: ClauseAddress;
}): ExceptionRecord => ({
  kind: "clause-wide-carve-out",
  clause: request.probeNoTmpFiles,
  mechanism: eslint,
  reason: "Probe clause carved out while the probe is retired",
  whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
});

const createClausewideclasssyntax = (request: {
  readonly classSyntax: ClauseAddress;
}): ExceptionRecord => ({
  kind: "clause-wide-carve-out",
  clause: request.classSyntax,
  mechanism: eslint,
  reason: "Class syntax carved out during migration",
  whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
});

const createClasssyntaxlocationunderaudit = (request: { readonly classSyntax: ClauseAddress }) =>
  ({
    ...createClasssyntaxlocation({ classSyntax: request.classSyntax }),
    mechanism: audit,
  }) satisfies Omit<Extract<ExceptionRecord, { kind: "authorised-location" }>, "file">;

const fullProjection = `import piece0 from "../team-rules/mechanisms/eslint/PD-1/plugin.ts";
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
    name: "hone-core/file-records/CD-14#class-syntax",
    files: [
      "src/a.ts",
      "src/b.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
  {
    name: "hone-core/file-records/probe/PD-1#no-tmp-files",
    files: [
      "route/\\\\[id\\\\].ts",
    ],
    rules: { "custom-lint/no-tmp-files": "off" },
  },
  {
    name: "hone-core/clause-wide-carve-out/CD-14#class-syntax",
    rules: { "hone/no-class-authoring": "off" },
  },
  {
    name: "hone-core/clause-wide-carve-out/probe/PD-1#no-tmp-files",
    rules: { "custom-lint/no-tmp-files": "off" },
  },
];
`;

const enablingOnlyProjection = `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`;

const enablingWithOptionsProjection = `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": ["error",{"max":2}] },
  },
];
`;

const carveOutOnlyProjection = `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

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
      "src/a.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const authorisedInBOnlyProjection = `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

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
      "src/b.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const sharedFileProjection = `import piece0 from "../team-rules/mechanisms/eslint/PD-1/plugin.ts";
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
    name: "hone-core/file-records/CD-14#class-syntax",
    files: [
      "src/b.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
  {
    name: "hone-core/file-records/CD-14#class-syntax, probe/PD-1#no-tmp-files",
    files: [
      "src/a.ts",
    ],
    rules: { "custom-lint/no-tmp-files": "off", "hone/no-class-authoring": "off" },
  },
];
`;

describe("projectionText", () => {
  it("generates the whole projection: piece blocks, then one block per set of clauses its files are excepted from, by that set's text, then clause-wide blocks by clause text", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const probeNoTmpFiles = createClauseAddress("probe/PD-1#no-tmp-files");
    assert(probeNoTmpFiles.outcome === "ok");
    const cd14piece = createCd14piece({ classSyntax: classSyntax.value });
    const probepiece = createProbepiece({ probeNoTmpFiles: probeNoTmpFiles.value });
    const classsyntaxlocation = createClasssyntaxlocation({ classSyntax: classSyntax.value });
    const classsyntaxcarveout = createClasssyntaxcarveout({ classSyntax: classSyntax.value });
    const notmpfileslocation = createNotmpfileslocation({ probeNoTmpFiles: probeNoTmpFiles.value });
    const clausewidenotmp = createClausewidenotmp({ probeNoTmpFiles: probeNoTmpFiles.value });
    const clausewideclasssyntax = createClausewideclasssyntax({ classSyntax: classSyntax.value });
    const paths = everyOk({
      entries: ["src/b.ts", "src/a.ts", "route/[id].ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [b, a, id] = paths.value;

    const text = projectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece, probepiece],
      records: [
        { ...classsyntaxlocation, file: b },
        clausewidenotmp,
        { ...classsyntaxcarveout, file: a },
        { ...notmpfileslocation, file: id },
        clausewideclasssyntax,
      ],
    });

    expect(text).toBe(fullProjection);
  });

  it("generates the same text whatever order the pieces and records arrive in", () => {
    const probeNoTmpFiles = createClauseAddress("probe/PD-1#no-tmp-files");
    assert(probeNoTmpFiles.outcome === "ok");
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const cd14piece = createCd14piece({ classSyntax: classSyntax.value });
    const probepiece = createProbepiece({ probeNoTmpFiles: probeNoTmpFiles.value });
    const classsyntaxlocation = createClasssyntaxlocation({ classSyntax: classSyntax.value });
    const classsyntaxcarveout = createClasssyntaxcarveout({ classSyntax: classSyntax.value });
    const notmpfileslocation = createNotmpfileslocation({ probeNoTmpFiles: probeNoTmpFiles.value });
    const clausewidenotmp = createClausewidenotmp({ probeNoTmpFiles: probeNoTmpFiles.value });
    const clausewideclasssyntax = createClausewideclasssyntax({ classSyntax: classSyntax.value });
    const paths = everyOk({
      entries: ["src/b.ts", "src/a.ts", "route/[id].ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [b, a, id] = paths.value;

    const text = projectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [probepiece, cd14piece],
      records: [
        clausewideclasssyntax,
        { ...notmpfileslocation, file: id },
        { ...classsyntaxcarveout, file: a },
        clausewidenotmp,
        { ...classsyntaxlocation, file: b },
      ],
    });

    expect(text).toBe(fullProjection);
  });

  it("holds only the enabling block when there are no records", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const cd14piece = createCd14piece({ classSyntax: classSyntax.value });

    const text = projectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece],
      records: [],
    });

    expect(text).toBe(enablingOnlyProjection);
  });

  it("enables a rule with options as an error entry followed by those options", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const cd14piece = createCd14piece({ classSyntax: classSyntax.value });

    const text = projectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [
        {
          ...cd14piece,
          clauses: [
            {
              address: classSyntax.value,
              ruleId: "hone/no-class-authoring",
              options: [{ max: 2 }],
            },
          ],
        },
      ],
      records: [],
    });

    expect(text).toBe(enablingWithOptionsProjection);
  });

  it("gives a namespace drawn from two modules the namespace plugin created from the rules of both", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const cd14piece = createCd14piece({ classSyntax: classSyntax.value });
    const piece: ProjectedPiece = {
      ...cd14piece,
      pluginImports: ["./tools/class.ts", "./tools/loops.ts"],
      pluginRules: [
        { rule: "no-class-authoring", source: 0 },
        { rule: "no-for-of", source: 1 },
      ],
    };

    const projection = projectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [piece],
      records: [],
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

  it("emits a file carve-out block whether or not the carve-out is forfeited, since the projection takes no touched set", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const cd14piece = createCd14piece({ classSyntax: classSyntax.value });
    const classsyntaxcarveout = createClasssyntaxcarveout({ classSyntax: classSyntax.value });
    const a = createRepoPath("src/a.ts");
    assert(a.outcome === "ok");

    const text = projectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece],
      records: [{ ...classsyntaxcarveout, file: a.value }],
    });

    expect(text).toBe(carveOutOnlyProjection);
  });

  it("emits the off block of a record whichever mechanism it carries", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const cd14piece = createCd14piece({ classSyntax: classSyntax.value });
    const classsyntaxlocationunderaudit = createClasssyntaxlocationunderaudit({
      classSyntax: classSyntax.value,
    });
    const b = createRepoPath("src/b.ts");
    assert(b.outcome === "ok");

    const text = projectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece],
      records: [{ ...classsyntaxlocationunderaudit, file: b.value }],
    });

    expect(text).toBe(authorisedInBOnlyProjection);
  });

  it("orders the files of a block by code unit, so src/B.ts precedes src/a.ts", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const cd14piece = createCd14piece({ classSyntax: classSyntax.value });
    const classsyntaxlocation = createClasssyntaxlocation({ classSyntax: classSyntax.value });
    const classsyntaxcarveout = createClasssyntaxcarveout({ classSyntax: classSyntax.value });
    const paths = everyOk({
      entries: ["src/a.ts", "src/B.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcA, b] = paths.value;

    const text = projectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece],
      records: [
        { ...classsyntaxcarveout, file: srcA },
        { ...classsyntaxlocation, file: b },
      ],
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
      "src/a.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`);
  });

  it("gives a file excepted from several clauses one block turning all their rules off, apart from files excepted from fewer", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const probeNoTmpFiles = createClauseAddress("probe/PD-1#no-tmp-files");
    assert(probeNoTmpFiles.outcome === "ok");
    const cd14piece = createCd14piece({ classSyntax: classSyntax.value });
    const probepiece = createProbepiece({ probeNoTmpFiles: probeNoTmpFiles.value });
    const classsyntaxlocation = createClasssyntaxlocation({ classSyntax: classSyntax.value });
    const classsyntaxcarveout = createClasssyntaxcarveout({ classSyntax: classSyntax.value });
    const notmpfileslocation = createNotmpfileslocation({ probeNoTmpFiles: probeNoTmpFiles.value });
    const paths = everyOk({
      entries: ["src/b.ts", "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [b, a] = paths.value;

    const text = projectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece, probepiece],
      records: [
        { ...classsyntaxcarveout, file: a },
        { ...classsyntaxlocation, file: b },
        { ...notmpfileslocation, file: a },
      ],
    });

    expect(text).toBe(sharedFileProjection);
  });

  it("groups the same files whatever order their records arrive in", () => {
    const probeNoTmpFiles = createClauseAddress("probe/PD-1#no-tmp-files");
    assert(probeNoTmpFiles.outcome === "ok");
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const cd14piece = createCd14piece({ classSyntax: classSyntax.value });
    const probepiece = createProbepiece({ probeNoTmpFiles: probeNoTmpFiles.value });
    const classsyntaxlocation = createClasssyntaxlocation({ classSyntax: classSyntax.value });
    const classsyntaxcarveout = createClasssyntaxcarveout({ classSyntax: classSyntax.value });
    const notmpfileslocation = createNotmpfileslocation({ probeNoTmpFiles: probeNoTmpFiles.value });
    const paths = everyOk({
      entries: ["src/b.ts", "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [b, a] = paths.value;

    const text = projectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [probepiece, cd14piece],
      records: [
        { ...notmpfileslocation, file: a },
        { ...classsyntaxlocation, file: b },
        { ...classsyntaxcarveout, file: a },
      ],
    });

    expect(text).toBe(sharedFileProjection);
  });

  it("lists a file once when both an authorised location and a carve-out except it from the same clause", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const cd14piece = createCd14piece({ classSyntax: classSyntax.value });
    const classsyntaxlocation = createClasssyntaxlocation({ classSyntax: classSyntax.value });
    const classsyntaxcarveout = createClasssyntaxcarveout({ classSyntax: classSyntax.value });
    const b = createRepoPath("src/b.ts");
    assert(b.outcome === "ok");

    const text = projectionText({
      namespacePluginSpecifier: NAMESPACE_PLUGIN_IMPORT,
      selectedPieces: [cd14piece],
      records: [
        { ...classsyntaxlocation, file: b.value },
        { ...classsyntaxcarveout, file: b.value },
      ],
    });

    expect(text).toBe(authorisedInBOnlyProjection);
  });
});
