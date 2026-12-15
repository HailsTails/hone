import { afterAll, assert, describe, expect, it } from "vitest";

import type { ExceptionRecord } from "../../../../../domain/records/discipline-exceptions/exception-record.ts";
import type { VersionOneWhyChain } from "../../../../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/create-clause-address.ts";
import type { RunnerClause } from "../../../../../domain/runner/runner-module-types.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { createDefaultDirectoryTreePort } from "../../../../node/file-system/directory-tree-port.ts";
import { createDefaultFileRemovalPort } from "../../../../node/file-system/file-removal-port.ts";
import { createDefaultDirectoryPort } from "../../../../node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../../../../node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { toolchainBoundEmbeddedRunner } from "../../../protocol/toolchain/toolchain-bound-runner.ts";
import {
  createEslintRunner,
  ESLINT_PROJECTED_KINDS,
} from "../embedded-runner/create-eslint-runner.ts";
import { createEslintProjectionFiles } from "../projection/projection-kinds.ts";
import { eslint9ToolchainModules } from "../toolchain/eslint-9/eslint-9-engine.ts";
import { createEslintPort } from "../toolchain/eslint-instance.ts";
import { defaultEslintToolchainPeers, loadEslintToolchain } from "../toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../toolchain/reused-rule-sources.ts";

const fileText = createDefaultFileTextPort({});

const fileRemoval = createDefaultFileRemovalPort({});

const modules = createDefaultModuleLoaderPort({});

const path = createDefaultPathPort({});

const directory = createDefaultDirectoryPort({});

const directoryTree = createDefaultDirectoryTreePort({});

const DEVELOPMENT_PEERS = defaultEslintToolchainPeers({
  installRoot: `${import.meta.dirname}/../../../../../..`,
  installForm: "source",
});

const ESLINT_10_TOOLCHAIN = loadEslintToolchain({ peers: DEVELOPMENT_PEERS });

const ESLINT_9_TOOLCHAIN = loadEslintToolchain({
  peers: { location: DEVELOPMENT_PEERS.location, modules: eslint9ToolchainModules },
});

const LINES = [
  {
    line: "eslint-10",
    eslintVersion: "10.15.0",
    classMessageNodeType: undefined,
    toolchain: ESLINT_10_TOOLCHAIN,
    eslintModule: DEVELOPMENT_PEERS.modules.eslint,
    reusedRuleSources: createReusedRuleSourcesPort(DEVELOPMENT_PEERS),
  },
  {
    line: "eslint-9",
    eslintVersion: "9.39.5",
    classMessageNodeType: null,
    toolchain: ESLINT_9_TOOLCHAIN,
    eslintModule: eslint9ToolchainModules.eslint,
    reusedRuleSources: createReusedRuleSourcesPort({
      location: DEVELOPMENT_PEERS.location,
      modules: eslint9ToolchainModules,
    }),
  },
];

const createEmbeddedRunner = (request: {
  readonly line: (typeof LINES)[number];
  readonly projectionFile: RepoPath;
}) =>
  toolchainBoundEmbeddedRunner({
    toolchain: request.line.toolchain,
    projectedKinds: ESLINT_PROJECTED_KINDS,
    runnerOf: (toolchain) =>
      createEslintRunner({
        projectionFile: request.projectionFile,
        fileText,
        fileRemoval,
        modules,
        path,
        eslint: createEslintPort({ toolchain, reusedRuleSources: request.line.reusedRuleSources }),
        moduleExtension: ".ts",
      }),
  });

const INSTALL_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);

const SCRATCH = absolutePathSchema.parse(
  path.join({ segments: [INSTALL_ROOT, "artefacts", "native-exceptions"] }),
);

afterAll(() => {
  directoryTree.remove({ path: SCRATCH });
});

const DONE = { outcome: "ok", value: undefined };

const ELEVEN_DONE = [DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE];

const CLASS_SYNTAX = { ruleSet: TOOL_RULE_SET, discipline: "CD-14", clause: "class-syntax" };

const createEslintClause = (request: { readonly classSyntax: ClauseAddress }): RunnerClause => ({
  address: request.classSyntax,
  anchor: { kind: "keyword", keyword: "class" },
  pieceRoot: `${INSTALL_ROOT}/src/infrastructure/engines/protocol/plugin-rules`,
  clauseSettings: {},
  edition: FIRST_EDITION,
  settings: {
    pluginNamespace: "hone",
    pluginModule: "class-authoring.ts",
    rule: "no-class-authoring",
  },
});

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

const createOwnedAuthorisedLocation = (request: { readonly classSyntax: ClauseAddress }) =>
  ({
    kind: "authorised-location",
    clause: request.classSyntax,
    mechanism: "eslint",
    reason: "wrapping factory for a library construction",
    provenance: {
      kind: "existing-authorisation",
      source: "fictional native unit fixture; not historical authorisation",
    },
    whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
  }) satisfies Omit<Extract<ExceptionRecord, { kind: "authorised-location" }>, "file">;

const createRouteAuthorisedLocation = (request: { readonly classSyntax: ClauseAddress }) =>
  ({
    kind: "authorised-location",
    clause: request.classSyntax,
    mechanism: "eslint",
    reason: "wrapping factory for a library construction",
    provenance: {
      kind: "existing-authorisation",
      source: "fictional native unit fixture route-brackets; not historical authorisation",
    },
    whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
  }) satisfies Omit<Extract<ExceptionRecord, { kind: "authorised-location" }>, "file">;

const createPackageLegacyCarveOut = (request: { readonly classSyntax: ClauseAddress }) =>
  ({
    kind: "file-carve-out",
    clause: request.classSyntax,
    mechanism: "eslint",
    reason: "Inherited class awaiting paydown",
    whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
  }) satisfies Omit<Extract<ExceptionRecord, { kind: "file-carve-out" }>, "file">;

const SETTINGS = `{
  "version": 1,
  "ruleSets": {},
  "clauses": {
    "CD-14#class-syntax": "eslint"
  }
}
`;

const PROJECTION = `import piece0 from "../../../src/infrastructure/engines/protocol/plugin-rules/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`;

const HAND_EDITED_PROJECTION = `import piece0 from "../../../src/infrastructure/engines/protocol/plugin-rules/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone-edited",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`;

const OWNED_PROJECTION = `import piece0 from "../../../src/infrastructure/engines/protocol/plugin-rules/class-authoring.ts";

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
      "src/owned.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const ROUTE_PROJECTION = `import piece0 from "../../../src/infrastructure/engines/protocol/plugin-rules/class-authoring.ts";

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
      "route/\\\\[id\\\\].ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const PACKAGE_LEGACY_ROOT_PROJECTION = `import piece0 from "../../../src/infrastructure/engines/protocol/plugin-rules/class-authoring.ts";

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
      "packages/a/legacy.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const PACKAGE_LEGACY_SLICE = `import piece0 from "../../../../../src/infrastructure/engines/protocol/plugin-rules/class-authoring.ts";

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
      "legacy.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const PROJECTED_CONFIG = `import projection from "./disciplines.eslint.mjs";

export default [
  { files: ["**/*.{ts,tsx,mts,cts}"] },
  ...projection,
];
`;

const OVERRIDE_AFTER_CONFIG = `import projection from "./disciplines.eslint.mjs";

export default [
  { files: ["**/*.{ts,tsx,mts,cts}"] },
  ...projection,
  { files: ["x.ts"], rules: { "hone/no-class-authoring": "off" } },
];
`;

const GLOBAL_IGNORE_CONFIG = `import projection from "./disciplines.eslint.mjs";

export default [
  { files: ["**/*.{ts,tsx,mts,cts}"] },
  { ignores: ["gen/**", "nothing-here/**"] },
  ...projection,
];
`;

const SEVERITY_ZERO_CONFIG = `import projection from "./disciplines.eslint.mjs";

export default [
  { files: ["**/*.{ts,tsx,mts,cts}"] },
  ...projection,
  { rules: { "hone/no-class-authoring": "off" } },
];
`;

const RE_ENABLED_CONFIG = `import projection from "./disciplines.eslint.mjs";

export default [
  { files: ["**/*.{ts,tsx,mts,cts}"] },
  ...projection,
  { files: ["src/owned.ts"], rules: { "hone/no-class-authoring": "error" } },
];
`;

const FRAGMENT_CONFIG = `import plugin from "../../../src/infrastructure/engines/protocol/plugin-rules/class-authoring.ts";

export default [
  { files: ["**/*.{ts,tsx,mts,cts}"] },
  {
    plugins: { "hone": plugin },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`;

const UNPROJECTED_CONFIG = `export default [
  { files: ["**/*.{ts,tsx,mts,cts}"] },
];
`;

const BARE_CONFIG = `export default [{ files: ["**/*.{ts,tsx,mts,cts}"] }];
`;

const SPREAD_SLICE_CONFIG = `import projection from "./disciplines.eslint.mjs";

export default [{ files: ["**/*.{ts,tsx,mts,cts}"] }, ...projection];
`;

const KEPT_CLASS = "export class Kept {}\n";

const PLAIN = "export const plain = 1;\n";

const DEFAULT_SUPPRESSIONS = `{
  "supp/a.ts": {
    "hone/no-class-authoring": {
      "count": 1
    }
  }
}
`;

const SCRIPTED_SUPPRESSIONS = `{
  "supp/b.ts": {
    "hone/no-class-authoring": {
      "count": 1
    }
  }
}
`;

const DORMANT_SUPPRESSIONS = `{
  "supp/clean.ts": {
    "hone/no-class-authoring": {
      "count": 1
    }
  }
}
`;

const NESTED_SUPPRESSIONS = `{
  "src/n.ts": {
    "hone/no-class-authoring": {
      "count": 1
    }
  }
}
`;

const SUPPRESSION_SCRIPTS = `{
  "name": "consumer",
  "scripts": {
    "lint": "eslint --suppressions-location custom/supp.json .",
    "lint2": "eslint --suppressions-location=custom/supp2.json ."
  }
}
`;

const OPTION_SCRIPTS = `{
  "name": "consumer",
  "scripts": {
    "lint": "eslint --rule 'hone/no-class-authoring: off' --ignore-pattern 'dormant/**' -c alt.config.mjs src",
    "lint:suppress": "eslint --suppress-all --suppress-rule hone/no-class-authoring src",
    "lint:extended": "eslint --rule 'hone/no-class-authoring-x: off' src",
    "lint:resolved": "eslint -c eslint.config.mjs --ignore-pattern 'gen/**' src",
    "lint:hidden": "eslint --ignore-pattern 'src/**' ."
  }
}
`;

describe.each(LINES)("the development install's $line toolchain", (line) => {
  it("loads the ESLint major its line names", async () => {
    const loaded = await line.toolchain;
    assert(
      loaded.outcome === "ok",
      `the ${line.line} toolchain loads from the development install`,
    );
    expect(loaded.value.eslintVersion).toBe(line.eslintVersion);
  });
});

const OVERRIDE_AFTER_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 1 },
        clause: CLASS_SYNTAX,
        file: "x.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [{ clause: CLASS_SYNTAX, file: "x.ts" }],
    nativeExceptions: [{ clause: CLASS_SYNTAX, file: "x.ts", kind: "config-override" }],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

const GLOBAL_IGNORE_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 1 },
        clause: CLASS_SYNTAX,
        file: "gen/g.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [
      { clause: CLASS_SYNTAX, file: "gen/g.ts" },
      { clause: CLASS_SYNTAX, file: "src/clean.ts" },
    ],
    nativeExceptions: [{ clause: CLASS_SYNTAX, file: "gen/g.ts", kind: "ignore" }],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

const SEVERITY_ZERO_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 1 },
        clause: CLASS_SYNTAX,
        file: "x.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [{ clause: CLASS_SYNTAX, file: "x.ts" }],
    nativeExceptions: [{ clause: CLASS_SYNTAX, file: "x.ts", kind: "config-override" }],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

const RE_ENABLED_RECORD_RUN = {
  outcome: "ok",
  value: {
    hits: [],
    measured: [],
    nativeExceptions: [],
    projection: "not-included",
    slices: [],
    unprojectedFolders: [],
  },
};

describe.each(LINES)(
  "real $line config resolution behind the ESLint runner's query instance, over a consumer repository",
  (line) => {
    it("reports an unrecorded override block placed after the projection as a config-override", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const xPath = createRepoPath("x.ts");
      assert(xPath.outcome === "ok");

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-override-after`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: repo }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: OVERRIDE_AFTER_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/x.ts`, text: KEPT_CLASS }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [xPath.value],
        trackedPaths: [xPath.value],
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE],
        OVERRIDE_AFTER_RUN,
      ]);
    });

    it("reports an unrecorded global ignore over a file holding a class, and core still finds the class", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const paths = everyOk({
        entries: ["gen/g.ts", "src/clean.ts"] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [genG, srcClean] = paths.value;

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-global-ignore`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/gen`) }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/src`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: GLOBAL_IGNORE_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/gen/g.ts`, text: KEPT_CLASS }),
        fileText.write({ path: `${repo}/src/clean.ts`, text: PLAIN }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [genG, srcClean],
        trackedPaths: [genG, srcClean],
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE],
        GLOBAL_IGNORE_RUN,
      ]);
    });

    it("reports a rule the team sets to severity 0 everywhere with no records as config-overrides, the projection still in effect", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const xPath = createRepoPath("x.ts");
      assert(xPath.outcome === "ok");

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-severity-zero`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: repo }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: SEVERITY_ZERO_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/x.ts`, text: KEPT_CLASS }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [xPath.value],
        trackedPaths: [xPath.value],
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE],
        SEVERITY_ZERO_RUN,
      ]);
    });

    it("finds no projection in effect when a later team block sets a recorded file back to error", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const ownedAuthorisedLocation = createOwnedAuthorisedLocation({
        classSyntax: classSyntax.value,
      });
      const owned = createRepoPath("src/owned.ts");
      assert(owned.outcome === "ok");

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-re-enabled-record`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/src`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: RE_ENABLED_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: OWNED_PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/src/owned.ts`, text: KEPT_CLASS }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [owned.value],
        trackedPaths: [owned.value],
        clauses: [eslintClause],
        records: [{ ...ownedAuthorisedLocation, file: owned.value }],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE],
        RE_ENABLED_RECORD_RUN,
      ]);
    });
  },
);

const SUPPRESSION_DEFAULT_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 1 },
        clause: CLASS_SYNTAX,
        file: "supp/a.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [{ clause: CLASS_SYNTAX, file: "supp/a.ts" }],
    nativeExceptions: [
      {
        clause: CLASS_SYNTAX,
        file: "supp/a.ts",
        kind: "suppression-entry",
        location: "eslint-suppressions.json",
      },
    ],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

const SUPPRESSION_SCRIPTED_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 1 },
        clause: CLASS_SYNTAX,
        file: "supp/b.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [
      { clause: CLASS_SYNTAX, file: "supp/b.ts" },
      { clause: CLASS_SYNTAX, file: "supp/clean.ts" },
    ],
    nativeExceptions: [
      {
        clause: CLASS_SYNTAX,
        file: "supp/b.ts",
        kind: "suppression-entry",
        location: "custom/supp.json",
      },
      {
        clause: CLASS_SYNTAX,
        file: "supp/clean.ts",
        kind: "suppression-entry",
        location: "custom/supp2.json",
      },
    ],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

const SUPPRESSION_NESTED_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 1 },
        clause: CLASS_SYNTAX,
        file: "packages/a/src/n.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [{ clause: CLASS_SYNTAX, file: "packages/a/src/n.ts" }],
    nativeExceptions: [
      {
        clause: CLASS_SYNTAX,
        file: "packages/a/src/n.ts",
        kind: "suppression-entry",
        location: "packages/a/eslint-suppressions.json",
      },
    ],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

const COMMAND_LINE_OPTIONS_RUN = {
  outcome: "ok",
  value: {
    hits: [],
    measured: [{ clause: CLASS_SYNTAX, file: "src/plain.ts" }],
    nativeExceptions: [
      {
        cause: { kind: "weakens-run" },
        clause: CLASS_SYNTAX,
        kind: "command-line-option",
        location: "package.json",
        option: "--rule hone/no-class-authoring: off",
        script: "lint",
      },
      {
        cause: { kind: "weakens-run" },
        clause: CLASS_SYNTAX,
        kind: "command-line-option",
        location: "package.json",
        option: "-c alt.config.mjs",
        script: "lint",
      },
      {
        cause: { kind: "weakens-run" },
        clause: CLASS_SYNTAX,
        kind: "command-line-option",
        location: "package.json",
        option: "--suppress-all",
        script: "lint:suppress",
      },
      {
        cause: { kind: "weakens-run" },
        clause: CLASS_SYNTAX,
        kind: "command-line-option",
        location: "package.json",
        option: "--suppress-rule hone/no-class-authoring",
        script: "lint:suppress",
      },
      {
        cause: { kind: "weakens-run" },
        clause: CLASS_SYNTAX,
        kind: "command-line-option",
        location: "package.json",
        option: "--ignore-pattern src/**",
        script: "lint:hidden",
      },
    ],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

describe.each(LINES)(
  "eslint-suppressions.json files and package.json lint scripts read by the ESLint runner on $line, over a consumer repository",
  (line) => {
    it("reports an entry in the default eslint-suppressions.json as a suppression-entry", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const paths = everyOk({
        entries: ["supp/a.ts", "eslint-suppressions.json"] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [suppA, eslintSuppressions] = paths.value;

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-suppression-default`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/supp`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: PROJECTED_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/eslint-suppressions.json`, text: DEFAULT_SUPPRESSIONS }),
        fileText.write({ path: `${repo}/supp/a.ts`, text: KEPT_CLASS }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [suppA],
        trackedPaths: [suppA, eslintSuppressions],
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE, DONE],
        SUPPRESSION_DEFAULT_RUN,
      ]);
    });

    it("reports entries in suppressions files a package.json script names in space and equals form, a dormant one included", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const paths = everyOk({
        entries: [
          "supp/b.ts",
          "supp/clean.ts",
          "package.json",
          "custom/supp.json",
          "custom/supp2.json",
        ] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [suppB, suppClean, packageManifest, customSupp, customSupp2] = paths.value;

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-suppression-scripted`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/supp`) }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/custom`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: PROJECTED_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/package.json`, text: SUPPRESSION_SCRIPTS }),
        fileText.write({ path: `${repo}/custom/supp.json`, text: SCRIPTED_SUPPRESSIONS }),
        fileText.write({ path: `${repo}/custom/supp2.json`, text: DORMANT_SUPPRESSIONS }),
        fileText.write({ path: `${repo}/supp/b.ts`, text: KEPT_CLASS }),
        fileText.write({ path: `${repo}/supp/clean.ts`, text: PLAIN }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [suppB, suppClean],
        trackedPaths: [suppB, suppClean, packageManifest, customSupp, customSupp2],
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([ELEVEN_DONE, SUPPRESSION_SCRIPTED_RUN]);
    });

    it("reports an entry in a nested tracked eslint-suppressions.json against its own directory", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const paths = everyOk({
        entries: ["packages/a/src/n.ts", "packages/a/eslint-suppressions.json"] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [srcN, eslintSuppressions] = paths.value;

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-suppression-nested`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/packages/a/src`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: PROJECTED_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({
          path: `${repo}/packages/a/eslint-suppressions.json`,
          text: NESTED_SUPPRESSIONS,
        }),
        fileText.write({ path: `${repo}/packages/a/src/n.ts`, text: KEPT_CLASS }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [srcN],
        trackedPaths: [srcN, eslintSuppressions],
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE, DONE],
        SUPPRESSION_NESTED_RUN,
      ]);
    });

    it("reports each command-line option that weakens the run, and neither one that changes nothing ESLint already does nor a rule id that merely extends the selected one", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const paths = everyOk({
        entries: ["src/plain.ts", "package.json"] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [srcPlain, packageManifest] = paths.value;

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-command-line-options`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/src`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: PROJECTED_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/package.json`, text: OPTION_SCRIPTS }),
        fileText.write({ path: `${repo}/src/plain.ts`, text: PLAIN }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [srcPlain],
        trackedPaths: [srcPlain, packageManifest],
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE, DONE],
        COMMAND_LINE_OPTIONS_RUN,
      ]);
    });
  },
);

const INLINE_FORM_FILES = [
  "i/disable-file.ts",
  "i/disable-file-named.ts",
  "i/disable-line.ts",
  "i/disable-next-line.ts",
  "i/rule-config.ts",
  "i/other-rule.ts",
  "i/enable.ts",
  "i/global.ts",
] as const;

const DISABLE_FILE = "/* eslint-disable */\nexport class Kept {}\n";

const DISABLE_FILE_NAMED = "/* eslint-disable hone/no-class-authoring */\nexport class Kept {}\n";

const DISABLE_LINE =
  "export const plain = 1;\nexport class Kept {} // eslint-disable-line hone/no-class-authoring\n";

const DISABLE_NEXT_LINE =
  "// eslint-disable-next-line hone/no-class-authoring\nexport class Kept {}\n";

const RULE_CONFIG = '/* eslint hone/no-class-authoring: "off" */\nexport class Kept {}\n';

const OTHER_RULE = "/* eslint-disable no-console */\nexport class Kept {}\n";

const ENABLE = "/* eslint-enable hone/no-class-authoring */\nexport class Kept {}\n";

const GLOBAL = "/* global foo */\nexport class Kept {}\n";

const INLINE_FORMS_REPORTED_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/disable-file.ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/disable-file-named.ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/disable-line.ts",
        snippet: "export class Kept {} // eslint-disable-line hone/no-class-authoring",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/disable-next-line.ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/rule-config.ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/other-rule.ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/enable.ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/global.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [
      { clause: CLASS_SYNTAX, file: "i/disable-file.ts" },
      { clause: CLASS_SYNTAX, file: "i/disable-file-named.ts" },
      { clause: CLASS_SYNTAX, file: "i/disable-line.ts" },
      { clause: CLASS_SYNTAX, file: "i/disable-next-line.ts" },
      { clause: CLASS_SYNTAX, file: "i/rule-config.ts" },
      { clause: CLASS_SYNTAX, file: "i/other-rule.ts" },
      { clause: CLASS_SYNTAX, file: "i/enable.ts" },
      { clause: CLASS_SYNTAX, file: "i/global.ts" },
    ],
    nativeExceptions: [
      {
        clause: CLASS_SYNTAX,
        file: "i/disable-file.ts",
        kind: "inline-disable",
        line: 1,
        reach: "every-selected-clause",
        text: "/* eslint-disable */",
      },
      {
        clause: CLASS_SYNTAX,
        file: "i/disable-file-named.ts",
        kind: "inline-disable",
        line: 1,
        reach: "one-clause",
        text: "/* eslint-disable hone/no-class-authoring */",
      },
      {
        clause: CLASS_SYNTAX,
        file: "i/disable-line.ts",
        kind: "inline-disable",
        line: 2,
        reach: "one-clause",
        text: "// eslint-disable-line hone/no-class-authoring",
      },
      {
        clause: CLASS_SYNTAX,
        file: "i/disable-next-line.ts",
        kind: "inline-disable",
        line: 1,
        reach: "one-clause",
        text: "// eslint-disable-next-line hone/no-class-authoring",
      },
      {
        clause: CLASS_SYNTAX,
        file: "i/rule-config.ts",
        kind: "inline-rule-config",
        line: 1,
        text: '/* eslint hone/no-class-authoring: "off" */',
      },
    ],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

const INLINE_FORMS_FOUND_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/disable-file.ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/disable-file-named.ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/disable-line.ts",
        snippet: "export class Kept {} // eslint-disable-line hone/no-class-authoring",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/disable-next-line.ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/rule-config.ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/other-rule.ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/enable.ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 2 },
        clause: CLASS_SYNTAX,
        file: "i/global.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [
      { clause: CLASS_SYNTAX, file: "i/disable-file.ts" },
      { clause: CLASS_SYNTAX, file: "i/disable-file-named.ts" },
      { clause: CLASS_SYNTAX, file: "i/disable-line.ts" },
      { clause: CLASS_SYNTAX, file: "i/disable-next-line.ts" },
      { clause: CLASS_SYNTAX, file: "i/rule-config.ts" },
      { clause: CLASS_SYNTAX, file: "i/other-rule.ts" },
      { clause: CLASS_SYNTAX, file: "i/enable.ts" },
      { clause: CLASS_SYNTAX, file: "i/global.ts" },
    ],
    nativeExceptions: [
      {
        clause: CLASS_SYNTAX,
        file: "i/disable-file.ts",
        kind: "inline-disable",
        line: 1,
        reach: "every-selected-clause",
        text: "/* eslint-disable */",
      },
      {
        clause: CLASS_SYNTAX,
        file: "i/disable-file-named.ts",
        kind: "inline-disable",
        line: 1,
        reach: "one-clause",
        text: "/* eslint-disable hone/no-class-authoring */",
      },
      {
        clause: CLASS_SYNTAX,
        file: "i/disable-line.ts",
        kind: "inline-disable",
        line: 2,
        reach: "one-clause",
        text: "// eslint-disable-line hone/no-class-authoring",
      },
      {
        clause: CLASS_SYNTAX,
        file: "i/disable-next-line.ts",
        kind: "inline-disable",
        line: 1,
        reach: "one-clause",
        text: "// eslint-disable-next-line hone/no-class-authoring",
      },
      {
        clause: CLASS_SYNTAX,
        file: "i/rule-config.ts",
        kind: "inline-rule-config",
        line: 1,
        text: '/* eslint hone/no-class-authoring: "off" */',
      },
    ],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

describe.each(LINES)(
  "inline configuration comments read by the ESLint runner's governance rule on real $line, over a consumer repository",
  (line) => {
    it("reports each disable and rule-config form naming the selected rule and none of the rest", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const inlineFormFiles = everyOk({ entries: INLINE_FORM_FILES, resolve: createRepoPath });
      assert(inlineFormFiles.outcome === "ok");

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-inline-forms-reported`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/i`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: PROJECTED_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/i/disable-file.ts`, text: DISABLE_FILE }),
        fileText.write({ path: `${repo}/i/disable-file-named.ts`, text: DISABLE_FILE_NAMED }),
        fileText.write({ path: `${repo}/i/disable-line.ts`, text: DISABLE_LINE }),
        fileText.write({ path: `${repo}/i/disable-next-line.ts`, text: DISABLE_NEXT_LINE }),
        fileText.write({ path: `${repo}/i/rule-config.ts`, text: RULE_CONFIG }),
        fileText.write({ path: `${repo}/i/other-rule.ts`, text: OTHER_RULE }),
        fileText.write({ path: `${repo}/i/enable.ts`, text: ENABLE }),
        fileText.write({ path: `${repo}/i/global.ts`, text: GLOBAL }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: inlineFormFiles.value,
        trackedPaths: inlineFormFiles.value,
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE],
        INLINE_FORMS_REPORTED_RUN,
      ]);
    });

    it("still finds the class in every file whatever its inline comment says", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const inlineFormFiles = everyOk({ entries: INLINE_FORM_FILES, resolve: createRepoPath });
      assert(inlineFormFiles.outcome === "ok");

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-inline-forms-found`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/i`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: PROJECTED_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/i/disable-file.ts`, text: DISABLE_FILE }),
        fileText.write({ path: `${repo}/i/disable-file-named.ts`, text: DISABLE_FILE_NAMED }),
        fileText.write({ path: `${repo}/i/disable-line.ts`, text: DISABLE_LINE }),
        fileText.write({ path: `${repo}/i/disable-next-line.ts`, text: DISABLE_NEXT_LINE }),
        fileText.write({ path: `${repo}/i/rule-config.ts`, text: RULE_CONFIG }),
        fileText.write({ path: `${repo}/i/other-rule.ts`, text: OTHER_RULE }),
        fileText.write({ path: `${repo}/i/enable.ts`, text: ENABLE }),
        fileText.write({ path: `${repo}/i/global.ts`, text: GLOBAL }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: inlineFormFiles.value,
        trackedPaths: inlineFormFiles.value,
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE],
        INLINE_FORMS_FOUND_RUN,
      ]);
    });
  },
);

const ROUTE_BRACKETS_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 1 },
        clause: CLASS_SYNTAX,
        file: "route/[id].ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 1 },
        clause: CLASS_SYNTAX,
        file: "route/i.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [
      { clause: CLASS_SYNTAX, file: "route/[id].ts" },
      { clause: CLASS_SYNTAX, file: "route/i.ts" },
    ],
    nativeExceptions: [],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

describe.each(LINES)(
  "real $line glob matching of the generated projection's record blocks, over a consumer repository",
  (line) => {
    it("matches route/[id].ts by its authorised location, leaving the projection current with no native exception", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const routeAuthorisedLocation = createRouteAuthorisedLocation({
        classSyntax: classSyntax.value,
      });
      const paths = everyOk({
        entries: ["route/[id].ts", "route/i.ts"] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [routeId, routeI] = paths.value;

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-route-brackets`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/route`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: PROJECTED_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: ROUTE_PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/route/[id].ts`, text: KEPT_CLASS }),
        fileText.write({ path: `${repo}/route/i.ts`, text: KEPT_CLASS }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [routeId, routeI],
        trackedPaths: [routeId, routeI],
        clauses: [eslintClause],
        records: [{ ...routeAuthorisedLocation, file: routeId }],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE, DONE],
        ROUTE_BRACKETS_RUN,
      ]);
    });
  },
);

const PROJECTION_MISSING_RUN = {
  outcome: "ok",
  value: { hits: [], measured: [], nativeExceptions: [], projection: "missing", slices: [] },
};

const PROJECTION_HAND_EDITED_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 1 },
        clause: CLASS_SYNTAX,
        file: "x.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [{ clause: CLASS_SYNTAX, file: "x.ts" }],
    nativeExceptions: [],
    projection: "out-of-date",
    slices: [],
    unprojectedFolders: [],
  },
};

const PROJECTION_NOT_IMPORTED_RUN = {
  outcome: "ok",
  value: {
    hits: [],
    measured: [],
    nativeExceptions: [],
    projection: "not-included",
    slices: [],
    unprojectedFolders: [],
  },
};

const FRAGMENT_NOT_PROJECTION_RUN = {
  outcome: "ok",
  value: {
    hits: [],
    measured: [],
    nativeExceptions: [],
    projection: "not-included",
    slices: [],
    unprojectedFolders: [],
  },
};

describe.each(LINES)(
  "the ESLint runner's projection states under real $line, over a consumer repository",
  (line) => {
    it("reports the projection missing when it was never generated", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const xPath = createRepoPath("x.ts");
      assert(xPath.outcome === "ok");

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-projection-missing`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: repo }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: UNPROJECTED_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/x.ts`, text: KEPT_CLASS }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [xPath.value],
        trackedPaths: [xPath.value],
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE],
        PROJECTION_MISSING_RUN,
      ]);
    });

    it("reports the projection out-of-date when it was hand-edited", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const xPath = createRepoPath("x.ts");
      assert(xPath.outcome === "ok");

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-projection-hand-edited`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: repo }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: PROJECTED_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: HAND_EDITED_PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/x.ts`, text: KEPT_CLASS }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [xPath.value],
        trackedPaths: [xPath.value],
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE],
        PROJECTION_HAND_EDITED_RUN,
      ]);
    });

    it("reports no projection in effect when the team config does not import the projection", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const xPath = createRepoPath("x.ts");
      assert(xPath.outcome === "ok");

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-projection-not-imported`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: repo }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: UNPROJECTED_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/x.ts`, text: KEPT_CLASS }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [xPath.value],
        trackedPaths: [xPath.value],
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE],
        PROJECTION_NOT_IMPORTED_RUN,
      ]);
    });

    it("reports no projection in effect when the piece's fragment is imported instead of the projection beside an authorised location", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const ownedAuthorisedLocation = createOwnedAuthorisedLocation({
        classSyntax: classSyntax.value,
      });
      const paths = everyOk({
        entries: ["src/owned.ts", "src/clean.ts"] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [srcOwned, srcClean] = paths.value;

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-fragment-not-projection`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/src`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: FRAGMENT_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: OWNED_PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/src/owned.ts`, text: KEPT_CLASS }),
        fileText.write({ path: `${repo}/src/clean.ts`, text: PLAIN }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [srcOwned, srcClean],
        trackedPaths: [srcOwned, srcClean],
        clauses: [eslintClause],
        records: [{ ...ownedAuthorisedLocation, file: srcOwned }],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE, DONE],
        FRAGMENT_NOT_PROJECTION_RUN,
      ]);
    });
  },
);

const ESLINT_10_PACKAGE = '{"name":"eslint","version":"10.11.0"}';

const ESLINT_9_PACKAGE = '{"name":"eslint","version":"9.39.5"}';

const ROOT_LINT_SCRIPT = '{"scripts":{"lint":"eslint ."}}';

const NEAREST_LOOKUP_LINT_SCRIPT =
  '{"scripts":{"lint":"eslint --flag v10_config_lookup_from_file ."}}';

const NEAREST_LOOKUP_TEAMS = [
  {
    version: "10.11.0",
    lintCommand: "eslint .",
    eslintPackage: ESLINT_10_PACKAGE,
    lintScript: ROOT_LINT_SCRIPT,
  },
  {
    version: "9.39.5",
    lintCommand: "eslint --flag v10_config_lookup_from_file .",
    eslintPackage: ESLINT_9_PACKAGE,
    lintScript: NEAREST_LOOKUP_LINT_SCRIPT,
  },
];

const MONOREPO_TRACKED = [
  "packages/a/x.ts",
  "package.json",
  "packages/a/eslint.config.mjs",
] as const;

const PACKAGE_CONFIG_APPLIED_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 1 },
        clause: CLASS_SYNTAX,
        file: "packages/a/x.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [{ clause: CLASS_SYNTAX, file: "packages/a/x.ts" }],
    nativeExceptions: [],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

const PACKAGE_CONFIG_FROM_THE_ROOT_RUN = {
  outcome: "ok",
  value: {
    hits: [],
    measured: [],
    nativeExceptions: [],
    projection: "not-included",
    slices: [],
    unprojectedFolders: [],
  },
};

const ROOT_CONFIG_DROPPED_RUN = {
  outcome: "ok",
  value: {
    hits: [],
    measured: [],
    nativeExceptions: [],
    projection: "not-included",
    slices: [
      { slice: "packages/a/disciplines.eslint.mjs", state: "missing" },
      { slice: "packages/a/disciplines.eslint.mjs", state: "not-applied" },
    ],
    unprojectedFolders: [],
  },
};

const ROOT_CONFIG_FROM_THE_ROOT_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 1 },
        clause: CLASS_SYNTAX,
        file: "packages/a/x.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [{ clause: CLASS_SYNTAX, file: "packages/a/x.ts" }],
    nativeExceptions: [],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

describe.each(LINES)(
  "the ESLint runner on $line follows the config lookup the team's own ESLint run uses, over a monorepo with a config per package",
  (line) => {
    it.each(NEAREST_LOOKUP_TEAMS)(
      "applies a package config's projection under ESLint $version running `$lintCommand`",
      async (team) => {
        const classSyntax = createClauseAddress("CD-14#class-syntax");
        assert(classSyntax.outcome === "ok");
        const carveOut = createPackageLegacyCarveOut({ classSyntax: classSyntax.value });
        const monorepoTracked = everyOk({ entries: MONOREPO_TRACKED, resolve: createRepoPath });
        assert(monorepoTracked.outcome === "ok");
        const [packageFile] = monorepoTracked.value;
        const legacy = createRepoPath("packages/a/legacy.ts");
        assert(legacy.outcome === "ok");

        const repo = absolutePathSchema.parse(
          `${SCRATCH}/${line.line}-package-config-applied-${team.version}`,
        );

        const madeFiles = [
          directoryTree.remove({ path: repo }),
          directory.create({ path: absolutePathSchema.parse(`${repo}/packages/a`) }),
          directory.create({ path: absolutePathSchema.parse(`${repo}/node_modules/eslint`) }),
          fileText.write({ path: `${repo}/eslint.config.mjs`, text: BARE_CONFIG }),
          fileText.write({
            path: `${repo}/disciplines.eslint.mjs`,
            text: PACKAGE_LEGACY_ROOT_PROJECTION,
          }),
          fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
          fileText.write({
            path: `${repo}/packages/a/eslint.config.mjs`,
            text: SPREAD_SLICE_CONFIG,
          }),
          fileText.write({
            path: `${repo}/packages/a/disciplines.eslint.mjs`,
            text: PACKAGE_LEGACY_SLICE,
          }),
          fileText.write({ path: `${repo}/packages/a/x.ts`, text: KEPT_CLASS }),
          fileText.write({
            path: `${repo}/node_modules/eslint/package.json`,
            text: team.eslintPackage,
          }),
          fileText.write({ path: `${repo}/package.json`, text: team.lintScript }),
        ];
        const projectionFiles = createEslintProjectionFiles();
        assert(projectionFiles.outcome === "ok");
        const embeddedRunner = createEmbeddedRunner({
          line,
          projectionFile: projectionFiles.value.versionOne,
        });

        const reported = await embeddedRunner.run({
          repoRoot: repo,
          installRoot: INSTALL_ROOT,
          declaredConfigRoots: [],
          files: [packageFile],
          trackedPaths: monorepoTracked.value,
          clauses: [createEslintClause({ classSyntax: classSyntax.value })],
          records: [{ ...carveOut, file: legacy.value }],
        });

        expect([madeFiles, reported]).toEqual([ELEVEN_DONE, PACKAGE_CONFIG_APPLIED_RUN]);
      },
    );

    it("finds no projection in effect under ESLint 9 run from the root, which loads only the root config", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const packageLegacyCarveOut = createPackageLegacyCarveOut({ classSyntax: classSyntax.value });
      const monorepoTracked = everyOk({ entries: MONOREPO_TRACKED, resolve: createRepoPath });
      assert(monorepoTracked.outcome === "ok");
      const [packageFile] = monorepoTracked.value;
      const legacy = createRepoPath("packages/a/legacy.ts");
      assert(legacy.outcome === "ok");

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-package-config-from-the-root`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/packages/a`) }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/node_modules/eslint`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: BARE_CONFIG }),
        fileText.write({
          path: `${repo}/disciplines.eslint.mjs`,
          text: PACKAGE_LEGACY_ROOT_PROJECTION,
        }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/packages/a/eslint.config.mjs`, text: SPREAD_SLICE_CONFIG }),
        fileText.write({
          path: `${repo}/packages/a/disciplines.eslint.mjs`,
          text: PACKAGE_LEGACY_SLICE,
        }),
        fileText.write({ path: `${repo}/packages/a/x.ts`, text: KEPT_CLASS }),
        fileText.write({
          path: `${repo}/node_modules/eslint/package.json`,
          text: ESLINT_9_PACKAGE,
        }),
        fileText.write({ path: `${repo}/package.json`, text: ROOT_LINT_SCRIPT }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [packageFile],
        trackedPaths: monorepoTracked.value,
        clauses: [eslintClause],
        records: [{ ...packageLegacyCarveOut, file: legacy.value }],
      });

      expect([madeFiles, reported]).toEqual([ELEVEN_DONE, PACKAGE_CONFIG_FROM_THE_ROOT_RUN]);
    });

    it.each(NEAREST_LOOKUP_TEAMS)(
      "finds no projection in effect where a package config drops it under ESLint $version running `$lintCommand`",
      async (team) => {
        const classSyntax = createClauseAddress("CD-14#class-syntax");
        assert(classSyntax.outcome === "ok");
        const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
        const monorepoTracked = everyOk({ entries: MONOREPO_TRACKED, resolve: createRepoPath });
        assert(monorepoTracked.outcome === "ok");
        const [packageFile] = monorepoTracked.value;

        const repo = absolutePathSchema.parse(
          `${SCRATCH}/${line.line}-root-config-dropped-${team.version}`,
        );

        const madeFiles = [
          directoryTree.remove({ path: repo }),
          directory.create({ path: absolutePathSchema.parse(`${repo}/packages/a`) }),
          directory.create({ path: absolutePathSchema.parse(`${repo}/node_modules/eslint`) }),
          fileText.write({ path: `${repo}/eslint.config.mjs`, text: SPREAD_SLICE_CONFIG }),
          fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
          fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
          fileText.write({ path: `${repo}/packages/a/eslint.config.mjs`, text: BARE_CONFIG }),
          fileText.write({ path: `${repo}/packages/a/x.ts`, text: KEPT_CLASS }),
          fileText.write({
            path: `${repo}/node_modules/eslint/package.json`,
            text: team.eslintPackage,
          }),
          fileText.write({ path: `${repo}/package.json`, text: team.lintScript }),
        ];
        const projectionFiles = createEslintProjectionFiles();
        assert(projectionFiles.outcome === "ok");
        const embeddedRunner = createEmbeddedRunner({
          line,
          projectionFile: projectionFiles.value.versionOne,
        });

        const reported = await embeddedRunner.run({
          repoRoot: repo,
          installRoot: INSTALL_ROOT,
          declaredConfigRoots: [],
          files: [packageFile],
          trackedPaths: monorepoTracked.value,
          clauses: [eslintClause],
          records: [],
        });

        expect([madeFiles, reported]).toEqual([
          [DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE],
          ROOT_CONFIG_DROPPED_RUN,
        ]);
      },
    );

    it("applies the root config's projection to every package under ESLint 9 run from the root", async () => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const monorepoTracked = everyOk({ entries: MONOREPO_TRACKED, resolve: createRepoPath });
      assert(monorepoTracked.outcome === "ok");
      const [packageFile] = monorepoTracked.value;

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-root-config-from-the-root`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/packages/a`) }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/node_modules/eslint`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: SPREAD_SLICE_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/packages/a/eslint.config.mjs`, text: BARE_CONFIG }),
        fileText.write({ path: `${repo}/packages/a/x.ts`, text: KEPT_CLASS }),
        fileText.write({
          path: `${repo}/node_modules/eslint/package.json`,
          text: ESLINT_9_PACKAGE,
        }),
        fileText.write({ path: `${repo}/package.json`, text: ROOT_LINT_SCRIPT }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [packageFile],
        trackedPaths: monorepoTracked.value,
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE],
        ROOT_CONFIG_FROM_THE_ROOT_RUN,
      ]);
    });
  },
);

const SLICE_JUDGED_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 1 },
        clause: CLASS_SYNTAX,
        file: "packages/a/x.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [{ clause: CLASS_SYNTAX, file: "packages/a/x.ts" }],
    nativeExceptions: [],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

const SLICE_MISSING_RUN = {
  outcome: "ok",
  value: {
    hits: [],
    measured: [],
    nativeExceptions: [],
    projection: "not-included",
    slices: [
      { slice: "packages/a/disciplines.eslint.mjs", state: "missing" },
      { slice: "packages/a/disciplines.eslint.mjs", state: "not-applied" },
    ],
    unprojectedFolders: [],
  },
};

const SLICE_NEVER_LOADED_RUN = {
  outcome: "ok",
  value: {
    hits: [
      {
        anchor: { column: 7, line: 1 },
        clause: CLASS_SYNTAX,
        file: "packages/a/x.ts",
        snippet: "export class Kept {}",
      },
    ],
    measured: [{ clause: CLASS_SYNTAX, file: "packages/a/x.ts" }],
    nativeExceptions: [],
    projection: "current",
    slices: [],
    unprojectedFolders: [],
  },
};

describe.each(LINES)("a package that spreads its own projection slice, on real $line", (line) => {
  it("lints from its own folder against its own config, honouring its carve-out", async () => {
    const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-slice-honoured`);
    const madeFiles = [
      directoryTree.remove({ path: repo }),
      directory.create({ path: absolutePathSchema.parse(`${repo}/packages/a`) }),
      fileText.write({ path: `${repo}/eslint.config.mjs`, text: BARE_CONFIG }),
      fileText.write({ path: `${repo}/packages/a/eslint.config.mjs`, text: SPREAD_SLICE_CONFIG }),
      fileText.write({
        path: `${repo}/packages/a/disciplines.eslint.mjs`,
        text: PACKAGE_LEGACY_SLICE,
      }),
    ];

    const linted = path.join({ segments: [repo, "packages", "a", "legacy.ts"] });
    const { ESLint } = await line.eslintModule();

    const results = await new ESLint({ cwd: `${repo}/packages/a` }).lintText(
      "export class Inherited {}\n",
      {
        filePath: linted,
      },
    );

    expect([madeFiles, results]).toEqual([
      [DONE, DONE, DONE, DONE, DONE],
      [
        {
          filePath: linted,
          messages: [],
          errorCount: 0,
          fatalErrorCount: 0,
          warningCount: 0,
          fixableErrorCount: 0,
          fixableWarningCount: 0,
          suppressedMessages: [],
          usedDeprecatedRules: [],
        },
      ],
    ]);
  });

  it("lints from its own folder against its own config, still flagging a file its carve-outs do not name", async () => {
    const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-slice-flagging`);
    const madeFiles = [
      directoryTree.remove({ path: repo }),
      directory.create({ path: absolutePathSchema.parse(`${repo}/packages/a`) }),
      fileText.write({ path: `${repo}/eslint.config.mjs`, text: BARE_CONFIG }),
      fileText.write({ path: `${repo}/packages/a/eslint.config.mjs`, text: SPREAD_SLICE_CONFIG }),
      fileText.write({
        path: `${repo}/packages/a/disciplines.eslint.mjs`,
        text: PACKAGE_LEGACY_SLICE,
      }),
    ];

    const linted = path.join({ segments: [repo, "packages", "a", "fresh.ts"] });
    const { ESLint } = await line.eslintModule();

    const results = await new ESLint({ cwd: `${repo}/packages/a` }).lintText(
      "export class Inherited {}\n",
      {
        filePath: linted,
      },
    );

    expect([madeFiles, results]).toEqual([
      [DONE, DONE, DONE, DONE, DONE],
      [
        {
          filePath: linted,
          messages: [
            {
              ruleId: "hone/no-class-authoring",
              severity: 2,
              message: expect.any(String),
              messageId: "noClass",
              nodeType: line.classMessageNodeType,
              line: 1,
              column: 8,
              endLine: 1,
              endColumn: 13,
            },
          ],
          errorCount: 1,
          fatalErrorCount: 0,
          warningCount: 0,
          fixableErrorCount: 0,
          fixableWarningCount: 0,
          source: "export class Inherited {}\n",
          suppressedMessages: [],
          usedDeprecatedRules: [],
        },
      ],
    ]);
  });

  it.each(NEAREST_LOOKUP_TEAMS)(
    "is judged the same by the check from the root under ESLint $version running `$lintCommand`: slice current and applied, the uncarved file flagged",
    async (team) => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const packageLegacyCarveOut = createPackageLegacyCarveOut({ classSyntax: classSyntax.value });
      const monorepoTracked = everyOk({ entries: MONOREPO_TRACKED, resolve: createRepoPath });
      assert(monorepoTracked.outcome === "ok");
      const [packageFile] = monorepoTracked.value;
      const legacy = createRepoPath("packages/a/legacy.ts");
      assert(legacy.outcome === "ok");

      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-slice-judged-${team.version}`);

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/packages/a`) }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/node_modules/eslint`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: BARE_CONFIG }),
        fileText.write({
          path: `${repo}/disciplines.eslint.mjs`,
          text: PACKAGE_LEGACY_ROOT_PROJECTION,
        }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/packages/a/eslint.config.mjs`, text: SPREAD_SLICE_CONFIG }),
        fileText.write({
          path: `${repo}/packages/a/disciplines.eslint.mjs`,
          text: PACKAGE_LEGACY_SLICE,
        }),
        fileText.write({ path: `${repo}/packages/a/x.ts`, text: KEPT_CLASS }),
        fileText.write({
          path: `${repo}/node_modules/eslint/package.json`,
          text: team.eslintPackage,
        }),
        fileText.write({ path: `${repo}/package.json`, text: team.lintScript }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [packageFile],
        trackedPaths: monorepoTracked.value,
        clauses: [eslintClause],
        records: [{ ...packageLegacyCarveOut, file: legacy.value }],
      });

      expect([madeFiles, reported]).toEqual([ELEVEN_DONE, SLICE_JUDGED_RUN]);
    },
  );

  it.each(NEAREST_LOOKUP_TEAMS)(
    "names the slice of a package whose config spreads no slice as missing and not applied under ESLint $version running `$lintCommand`",
    async (team) => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
      const monorepoTracked = everyOk({ entries: MONOREPO_TRACKED, resolve: createRepoPath });
      assert(monorepoTracked.outcome === "ok");
      const [packageFile] = monorepoTracked.value;

      const repo = absolutePathSchema.parse(
        `${SCRATCH}/${line.line}-slice-missing-${team.version}`,
      );

      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/packages/a`) }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/node_modules/eslint`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: SPREAD_SLICE_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/packages/a/eslint.config.mjs`, text: BARE_CONFIG }),
        fileText.write({ path: `${repo}/packages/a/x.ts`, text: KEPT_CLASS }),
        fileText.write({
          path: `${repo}/node_modules/eslint/package.json`,
          text: team.eslintPackage,
        }),
        fileText.write({ path: `${repo}/package.json`, text: team.lintScript }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const reported = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [packageFile],
        trackedPaths: monorepoTracked.value,
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, reported]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE],
        SLICE_MISSING_RUN,
      ]);
    },
  );

  it("requires no slice for a package config ESLint 9 never loads, resolving every file from the root config", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const eslintClause = createEslintClause({ classSyntax: classSyntax.value });
    const monorepoTracked = everyOk({ entries: MONOREPO_TRACKED, resolve: createRepoPath });
    assert(monorepoTracked.outcome === "ok");
    const [packageFile] = monorepoTracked.value;

    const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-slice-never-loaded`);

    const madeFiles = [
      directoryTree.remove({ path: repo }),
      directory.create({ path: absolutePathSchema.parse(`${repo}/packages/a`) }),
      directory.create({ path: absolutePathSchema.parse(`${repo}/node_modules/eslint`) }),
      fileText.write({ path: `${repo}/eslint.config.mjs`, text: SPREAD_SLICE_CONFIG }),
      fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: PROJECTION }),
      fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
      fileText.write({ path: `${repo}/packages/a/eslint.config.mjs`, text: BARE_CONFIG }),
      fileText.write({ path: `${repo}/packages/a/x.ts`, text: KEPT_CLASS }),
      fileText.write({ path: `${repo}/node_modules/eslint/package.json`, text: ESLINT_9_PACKAGE }),
      fileText.write({ path: `${repo}/package.json`, text: ROOT_LINT_SCRIPT }),
    ];
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const embeddedRunner = createEmbeddedRunner({
      line,
      projectionFile: projectionFiles.value.versionOne,
    });

    const reported = await embeddedRunner.run({
      repoRoot: repo,
      installRoot: INSTALL_ROOT,
      declaredConfigRoots: [],
      files: [packageFile],
      trackedPaths: monorepoTracked.value,
      clauses: [eslintClause],
      records: [],
    });

    expect([madeFiles, reported]).toEqual([
      [DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE, DONE],
      SLICE_NEVER_LOADED_RUN,
    ]);
  });
});
