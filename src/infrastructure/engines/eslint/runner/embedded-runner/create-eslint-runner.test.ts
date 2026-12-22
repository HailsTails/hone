import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleExtension } from "../../../../../application/ports/host/module-extension.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { ExceptionRecord } from "../../../../../domain/records/discipline-exceptions/exception-record.ts";
import { isAbsolutePath } from "../../../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath, isRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import type { RunnerClause } from "../../../../../domain/runner/runner-module-types.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { isEveryValue } from "../../../../../domain/settings/every-value.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { createVersionOneProjectionPort, ESLINT_PROJECTED_KINDS } from "./create-eslint-runner.ts";

const REPO_ROOT = "/repo";
const INSTALL_ROOT = "/repo/node_modules/@hailstails/hone";

const ROOTS = { repoRoot: REPO_ROOT, installRoot: INSTALL_ROOT } as const;
const PIECE_ROOT = "/repo/node_modules/@hailstails/hone/mechanisms/eslint/CD-14";
const LOOPS_PIECE_ROOT = "/repo/node_modules/@hailstails/hone/mechanisms/eslint/CD-15";
const ESLINT = "eslint" as const;

const CLASS_SETTINGS = {
  pluginNamespace: "hone",
  pluginModule: "cd14/cd14.eslint-plugin.ts",
  rule: "no-class-authoring",
};

const createClassClause = (request: { readonly classSyntax: ClauseAddress }) =>
  ({
    address: request.classSyntax,
    anchor: { kind: "keyword", keyword: "class" },
    pieceRoot: PIECE_ROOT,
    clauseSettings: {},
    settings: CLASS_SETTINGS,
  }) satisfies Omit<RunnerClause, "edition">;

const createLoopsClause = (request: { readonly forOf: ClauseAddress }) =>
  ({
    address: request.forOf,
    anchor: { kind: "keyword", keyword: "for" },
    pieceRoot: LOOPS_PIECE_ROOT,
    clauseSettings: {},
    settings: {
      pluginNamespace: "loops",
      pluginModule: "loops/loops.eslint-plugin.ts",
      rule: "no-for-of",
    },
  }) satisfies Omit<RunnerClause, "edition">;

const createAuthorisedFactory = (request: { readonly classSyntax: ClauseAddress }) =>
  ({
    kind: "authorised-location",
    provenance: {
      kind: "existing-authorisation",
      source:
        "fictional unit fixture mechanisms/eslint/runner/create-eslint-runner.test.ts#FACTORY_LOCATION; not historical authorisation",
    },
    clause: request.classSyntax,
    mechanism: ESLINT,
    reason: "the wrapping factory for the library",
  }) satisfies Omit<Extract<ExceptionRecord, { kind: "authorised-location" }>, "file">;

const ROOT_PROJECTION_WITH_PACKAGE_LOCATION = `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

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
      "packages/a/src/factory.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const PACKAGE_A_SLICE = `import piece0 from "../../node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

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
      "src/factory.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;
const TWO_PIECE_ADDRESSES = ["CD-14#class-syntax", "CD-15#for-of"] as const;

const createProjectRequest = (request: {
  readonly classSyntax: ClauseAddress;
  readonly trackedPaths: readonly RepoPath[];
  readonly records: readonly ExceptionRecord[];
  readonly edition: Edition;
}) => ({
  declaredConfigRoots: [],
  trackedPaths: request.trackedPaths,
  clauses: [
    { ...createClassClause({ classSyntax: request.classSyntax }), edition: request.edition },
  ],
  records: request.records,
});

const POSIX_PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const createFileText = () => ({
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({
    outcome: "failed",
    error: { kind: "unreadable", path: "/repo/absent", detail: "absent" },
  }),
  write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
});

const createProjection = ({
  projectionFile,
  fileText,
  path = POSIX_PATH,
  moduleExtension = ".ts",
}: {
  readonly projectionFile: RepoPath;
  readonly fileText: FileTextPort;
  readonly path?: PathPort;
  readonly moduleExtension?: ModuleExtension;
}) =>
  createVersionOneProjectionPort({
    projectionFile,
    fileText,
    fileRemoval: { remove: vi.fn() },
    path,
    moduleExtension,
  });

describe("ESLINT_PROJECTED_KINDS", () => {
  it("declares config-override and inline-disable as the kinds its projection carries, since a file record turns the rule off for that file", () => {
    const kinds = ESLINT_PROJECTED_KINDS;

    expect(kinds).toEqual(["config-override", "inline-disable"]);
  });
});

describe("createVersionOneProjectionPort preparing the projection", () => {
  it("uses the edition two options in the projection", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const fileText = createFileText();
    const projection = createProjection({ projectionFile: built.value, fileText });
    const clause = {
      ...createClassClause({ classSyntax: classSyntax.value }),
      edition: secondEdition.value,
      settings: {
        ...CLASS_SETTINGS,
        options: [{ max: 1 }],
        optionsByEdition: { "2": [{ max: 2 }] },
      },
    };

    const prepared = await projection.prepare({
      repoRoot,
      installRoot,
      declaredConfigRoots: [],
      trackedPaths: [],
      clauses: [clause],
      records: [],
    });

    const writes = fileText.write.mock.calls;

    expect({ prepared, writes }).toEqual({
      prepared: { outcome: "ok", value: [{ path: built.value, effect: "written" }] },
      writes: [
        [
          {
            path: "/repo/disciplines.eslint.mjs",
            text: `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": ["error",{"max":2}] },
  },
];
`,
          },
        ],
      ],
    });
  });

  it("writes the projection generated from the clauses and records to the projection file at the repository root", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const authorisedFactory = createAuthorisedFactory({ classSyntax: classSyntax.value });
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = { projectionFile: "disciplines.eslint.mjs", factory: "src/factory.ts" } as const;
    assert(isEveryValue(built, isRepoPath));
    const { projectionFile, factory } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    const projection = createProjection({ projectionFile, fileText });
    const request = {
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [],
        records: [{ ...authorisedFactory, file: factory }],
      }),
      repoRoot,
      installRoot,
    };

    const prepared = await projection.prepare(request);

    const writes = fileText.write.mock.calls;

    expect({ prepared, writes }).toEqual({
      prepared: { outcome: "ok", value: [{ path: projectionFile, effect: "written" }] },
      writes: [
        [
          {
            path: "/repo/disciplines.eslint.mjs",
            text: `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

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
      "src/factory.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`,
          },
        ],
      ],
    });
  });

  it("imports a shipped piece of a packaged core install by the package name the core install gives", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    fileText.read.mockReturnValueOnce({ outcome: "ok", value: '{ "name": "@hailstails/hone" }' });
    const projection = createProjection({
      projectionFile: built.value,
      fileText,
      moduleExtension: ".js",
    });
    const request = {
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [],
        records: [],
      }),
      repoRoot,
      installRoot,
    };

    await projection.prepare(request);

    const writes = fileText.write.mock.calls;

    expect(writes).toEqual([
      [
        {
          path: "/repo/disciplines.eslint.mjs",
          text: `import piece0 from "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`,
        },
      ],
    ]);
  });

  it("passes on that the core install cannot be named, writing nothing", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    fileText.read.mockReturnValueOnce({ outcome: "ok", value: "{}" });
    const projection = createProjection({
      projectionFile: built.value,
      fileText,
      moduleExtension: ".js",
    });
    const request = {
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [],
        records: [],
      }),
      repoRoot,
      installRoot,
    };

    const prepared = await projection.prepare(request);

    const writes = fileText.write.mock.calls;

    expect({ prepared, writes }).toEqual({
      prepared: {
        outcome: "failed",
        error: [
          {
            kind: "tool-failed",
            detail:
              "the core install's /repo/node_modules/@hailstails/hone/package.json names no package",
          },
        ],
      },
      writes: [],
    });
  });
});

describe("createVersionOneProjectionPort preparing the selected pieces", () => {
  it("is piece-invalid when two selected clauses share one rule id, writing nothing", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const classClause = createClassClause({ classSyntax });
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    const projection = createProjection({ projectionFile: built.value, fileText });

    const prepared = await projection.prepare({
      repoRoot,
      installRoot,
      declaredConfigRoots: [],
      trackedPaths: [],
      clauses: [
        { ...classClause, edition: firstEdition.value },
        { ...classClause, edition: firstEdition.value, address: forOf },
      ],
      records: [],
    });

    const writes = fileText.write.mock.calls;

    expect({ prepared, writes }).toEqual({
      prepared: {
        outcome: "failed",
        error: [
          {
            kind: "piece-invalid",
            pieceRoot: PIECE_ROOT,
            detail: "the rule hone/no-class-authoring is already selected from another piece",
          },
        ],
      },
      writes: [],
    });
  });

  it("prepares two pieces whose rules share one plugin namespace from different modules", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const classClause = createClassClause({ classSyntax });
    const loopsClause = createLoopsClause({ forOf });
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createProjection({
      projectionFile: built.value,
      fileText: createFileText(),
    });
    const sharedNamespaceLoops = {
      ...loopsClause,
      edition: firstEdition.value,
      settings: {
        pluginNamespace: "hone",
        pluginModule: "loops/loops.eslint-plugin.ts",
        rule: "no-for-of",
      },
    };

    const prepared = await projection.prepare({
      repoRoot,
      installRoot,
      declaredConfigRoots: [],
      trackedPaths: [],
      clauses: [{ ...classClause, edition: firstEdition.value }, sharedNamespaceLoops],
      records: [],
    });

    expect(prepared).toEqual({
      outcome: "ok",
      value: [{ path: built.value, effect: "written" }],
    });
  });

  it("is piece-invalid naming a rule two pieces select", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const classClause = createClassClause({ classSyntax });
    const loopsClause = createLoopsClause({ forOf });
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createProjection({
      projectionFile: built.value,
      fileText: createFileText(),
    });
    const sharedRuleLoops = {
      ...loopsClause,
      edition: firstEdition.value,
      settings: {
        pluginNamespace: "hone",
        pluginModule: "loops/loops.eslint-plugin.ts",
        rule: "no-class-authoring",
      },
    };

    const prepared = await projection.prepare({
      repoRoot,
      installRoot,
      declaredConfigRoots: [],
      trackedPaths: [],
      clauses: [{ ...classClause, edition: firstEdition.value }, sharedRuleLoops],
      records: [],
    });

    expect(prepared).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: LOOPS_PIECE_ROOT,
          detail: "the rule hone/no-class-authoring is already selected from another piece",
        },
      ],
    });
  });

  it("is piece-invalid for a piece on another drive from the repository, naming its piece root and writing nothing", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = {
      repoRoot: "C:\\repo",
      installRoot: "C:\\repo\\node_modules\\@hailstails\\hone",
    } as const;
    assert(isEveryValue(roots, isAbsolutePath));
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    const projection = createProjection({
      projectionFile: built.value,
      fileText,
      path: createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" }),
    });
    const otherDrivePiece = {
      ...createClassClause({ classSyntax: classSyntax.value }),
      pieceRoot: "D:\\dc\\mechanisms\\eslint\\CD-14",
      edition: firstEdition.value,
    };

    const prepared = await projection.prepare({
      ...roots,
      declaredConfigRoots: [],
      trackedPaths: [],
      clauses: [otherDrivePiece],
      records: [],
    });

    const writes = fileText.write.mock.calls;

    expect({ prepared, writes }).toEqual({
      prepared: {
        outcome: "failed",
        error: [
          {
            kind: "piece-invalid",
            pieceRoot: "D:\\dc\\mechanisms\\eslint\\CD-14",
            detail: expect.stringContaining("different root"),
          },
        ],
      },
      writes: [],
    });
  });
});

describe("createVersionOneProjectionPort preparing plugin namespace ownership", () => {
  const createNamespaceRequest = (request: {
    readonly address: ClauseAddress;
    readonly pluginNamespace: string;
    readonly edition: Edition;
  }) => ({
    declaredConfigRoots: [],
    trackedPaths: [],
    records: [],
    clauses: [
      {
        ...createClassClause({ classSyntax: request.address }),
        settings: { ...CLASS_SETTINGS, pluginNamespace: request.pluginNamespace },
        edition: request.edition,
      },
    ],
  });

  it.each([
    {
      pluginNamespace: "hone",
      detail:
        "the plugin namespace hone belongs to Hone; the rule set acme must use acme or acme-<name>",
    },
    {
      pluginNamespace: "hone-x",
      detail:
        "the plugin namespace hone-x belongs to Hone; the rule set acme must use acme or acme-<name>",
    },
    {
      pluginNamespace: "hone-core",
      detail:
        "the plugin namespace hone-core belongs to Hone; the rule set acme must use acme or acme-<name>",
    },
    {
      pluginNamespace: "hone-acme",
      detail:
        "the plugin namespace hone-acme belongs to Hone; the rule set acme must use acme or acme-<name>",
    },
  ])(
    "refuses the namespace $pluginNamespace for a team piece as belonging to the tool",
    async ({ pluginNamespace, detail }) => {
      assert(isEveryValue(ROOTS, isAbsolutePath));
      const { repoRoot, installRoot } = ROOTS;
      const built = createRepoPath("disciplines.eslint.mjs");
      assert(built.outcome === "ok");
      const address = createClauseAddress("acme/CD-14#class-syntax");
      assert(address.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const projection = createProjection({
        projectionFile: built.value,
        fileText: createFileText(),
      });
      const request = {
        ...createNamespaceRequest({
          address: address.value,
          pluginNamespace,
          edition: firstEdition.value,
        }),
        repoRoot,
        installRoot,
      };

      const prepared = await projection.prepare(request);

      expect(prepared).toEqual({
        outcome: "failed",
        error: [{ kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail }],
      });
    },
  );

  it.each([
    {
      pluginNamespace: "loops",
      detail:
        "the plugin namespace loops is not owned by the rule set acme; use acme or acme-<name>",
    },
    {
      pluginNamespace: "acmeish",
      detail:
        "the plugin namespace acmeish is not owned by the rule set acme; use acme or acme-<name>",
    },
    {
      pluginNamespace: "acm",
      detail: "the plugin namespace acm is not owned by the rule set acme; use acme or acme-<name>",
    },
    {
      pluginNamespace: "honeycomb",
      detail:
        "the plugin namespace honeycomb is not owned by the rule set acme; use acme or acme-<name>",
    },
  ])(
    "refuses the namespace $pluginNamespace for a team piece as not owned by its rule set",
    async ({ pluginNamespace, detail }) => {
      assert(isEveryValue(ROOTS, isAbsolutePath));
      const { repoRoot, installRoot } = ROOTS;
      const built = createRepoPath("disciplines.eslint.mjs");
      assert(built.outcome === "ok");
      const address = createClauseAddress("acme/CD-14#class-syntax");
      assert(address.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const projection = createProjection({
        projectionFile: built.value,
        fileText: createFileText(),
      });
      const request = {
        ...createNamespaceRequest({
          address: address.value,
          pluginNamespace,
          edition: firstEdition.value,
        }),
        repoRoot,
        installRoot,
      };

      const prepared = await projection.prepare(request);

      expect(prepared).toEqual({
        outcome: "failed",
        error: [{ kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail }],
      });
    },
  );

  it.each(["honeycomb", "honeycomb-x"])(
    "accepts the namespace %s for the team rule set honeycomb",
    async (pluginNamespace) => {
      assert(isEveryValue(ROOTS, isAbsolutePath));
      const { repoRoot, installRoot } = ROOTS;
      const built = createRepoPath("disciplines.eslint.mjs");
      assert(built.outcome === "ok");
      const address = createClauseAddress("honeycomb/CD-14#class-syntax");
      assert(address.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const projection = createProjection({
        projectionFile: built.value,
        fileText: createFileText(),
      });
      const request = {
        ...createNamespaceRequest({
          address: address.value,
          pluginNamespace,
          edition: firstEdition.value,
        }),
        repoRoot,
        installRoot,
      };

      const prepared = await projection.prepare(request);

      expect(prepared).toEqual({
        outcome: "ok",
        value: [{ path: "disciplines.eslint.mjs", effect: "written" }],
      });
    },
  );

  it("keeps the plain reserved message for hone-core on Hone's own rule set", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createProjection({
      projectionFile: built.value,
      fileText: createFileText(),
    });
    const request = {
      ...createNamespaceRequest({
        address: address.value,
        pluginNamespace: "hone-core",
        edition: firstEdition.value,
      }),
      repoRoot,
      installRoot,
    };

    const prepared = await projection.prepare(request);

    expect(prepared).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail: "the plugin namespace hone-core is reserved for hone's own rules",
        },
      ],
    });
  });

  it.each([
    {
      pluginNamespace: "",
      detail:
        "✖ Invalid string: must match pattern /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/\n  → at pluginNamespace",
    },
    {
      pluginNamespace: "acme-",
      detail:
        "✖ Invalid string: must match pattern /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/\n  → at pluginNamespace",
    },
    {
      pluginNamespace: "Acme",
      detail:
        "✖ Invalid string: must match pattern /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/\n  → at pluginNamespace",
    },
    {
      pluginNamespace: "acme--x",
      detail:
        "✖ Invalid string: must match pattern /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/\n  → at pluginNamespace",
    },
    {
      pluginNamespace: "-acme",
      detail:
        "✖ Invalid string: must match pattern /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/\n  → at pluginNamespace",
    },
  ])("rejects the malformed namespace $pluginNamespace", async ({ pluginNamespace, detail }) => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const address = createClauseAddress("acme/CD-14#class-syntax");
    assert(address.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createProjection({
      projectionFile: built.value,
      fileText: createFileText(),
    });
    const request = {
      ...createNamespaceRequest({
        address: address.value,
        pluginNamespace,
        edition: firstEdition.value,
      }),
      repoRoot,
      installRoot,
    };

    const prepared = await projection.prepare(request);

    expect(prepared).toEqual({
      outcome: "failed",
      error: [{ kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail }],
    });
  });

  it.each(["acme", "acme-x", "acme-cd14"])(
    "accepts the namespace %s for a team piece",
    async (pluginNamespace) => {
      assert(isEveryValue(ROOTS, isAbsolutePath));
      const { repoRoot, installRoot } = ROOTS;
      const built = createRepoPath("disciplines.eslint.mjs");
      assert(built.outcome === "ok");
      const address = createClauseAddress("acme/CD-14#class-syntax");
      assert(address.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const projection = createProjection({
        projectionFile: built.value,
        fileText: createFileText(),
      });
      const request = {
        ...createNamespaceRequest({
          address: address.value,
          pluginNamespace,
          edition: firstEdition.value,
        }),
        repoRoot,
        installRoot,
      };

      const prepared = await projection.prepare(request);

      expect(prepared).toEqual({
        outcome: "ok",
        value: [{ path: "disciplines.eslint.mjs", effect: "written" }],
      });
    },
  );

  it("still accepts Hone's own namespaces for the shared rule set", async () => {
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createProjection({
      projectionFile: built.value,
      fileText: createFileText(),
    });
    const request = {
      ...createNamespaceRequest({
        address: address.value,
        pluginNamespace: "hone",
        edition: firstEdition.value,
      }),
      repoRoot,
      installRoot,
    };

    const prepared = await projection.prepare(request);

    expect(prepared).toEqual({
      outcome: "ok",
      value: [{ path: "disciplines.eslint.mjs", effect: "written" }],
    });
  });
});

describe("createVersionOneProjectionPort preparing package projection slices", () => {
  it("projects the root projection and each package's slice, the package's records relative to its folder", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const authorisedFactory = createAuthorisedFactory({ classSyntax: classSyntax.value });
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "team.eslint.mjs",
      packageFactory: "packages/a/src/factory.ts",
      packageAConfig: "packages/a/eslint.config.mjs",
    } as const;
    assert(isEveryValue(built, isRepoPath));
    const { projectionFile, packageFactory, packageAConfig } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    const projection = createProjection({ projectionFile, fileText });
    const request = {
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [packageAConfig],
        records: [{ ...authorisedFactory, file: packageFactory }],
      }),
      repoRoot,
      installRoot,
    };

    const prepared = await projection.prepare(request);

    const writes = fileText.write.mock.calls;

    expect({ prepared, writes }).toEqual({
      prepared: {
        outcome: "ok",
        value: [
          { path: "team.eslint.mjs", effect: "written" },
          { path: "packages/a/team.eslint.mjs", effect: "written" },
        ],
      },
      writes: [
        [{ path: "/repo/team.eslint.mjs", text: ROOT_PROJECTION_WITH_PACKAGE_LOCATION }],
        [{ path: "/repo/packages/a/team.eslint.mjs", text: PACKAGE_A_SLICE }],
      ],
    });
  });

  it("projects only the root slice for a folder with a tracked config when ESLint resolves every file from the root config", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "disciplines.eslint.mjs",
      packageAConfig: "packages/a/eslint.config.mjs",
    } as const;
    assert(isEveryValue(built, isRepoPath));
    const { projectionFile, packageAConfig } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    fileText.read
      .mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/disciplines.json", detail: "absent" },
      })
      .mockReturnValueOnce({ outcome: "ok", value: '{ "version": "9.39.5" }' });
    const projection = createProjection({ projectionFile, fileText });
    const request = {
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [packageAConfig],
        records: [],
      }),
      repoRoot,
      installRoot,
    };

    const prepared = await projection.prepare(request);

    const writes = fileText.write.mock.calls;

    expect({ prepared, writes }).toEqual({
      prepared: { outcome: "ok", value: [{ path: projectionFile, effect: "written" }] },
      writes: [
        [
          {
            path: "/repo/disciplines.eslint.mjs",
            text: `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`,
          },
        ],
      ],
    });
  });

  it("still projects the slice of a root disciplines.json declares when ESLint resolves every file from the root config", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "disciplines.eslint.mjs",
      packageWeb: "packages/web",
    } as const;
    assert(isEveryValue(built, isRepoPath));
    const { projectionFile, packageWeb } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    fileText.read
      .mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/disciplines.json", detail: "absent" },
      })
      .mockReturnValueOnce({ outcome: "ok", value: '{ "version": "9.39.5" }' });
    const projection = createProjection({ projectionFile, fileText });
    const request = {
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [],
        records: [],
      }),
      declaredConfigRoots: [packageWeb],
      repoRoot,
      installRoot,
    };

    const prepared = await projection.prepare(request);

    expect(prepared).toEqual({
      outcome: "ok",
      value: [
        { path: "disciplines.eslint.mjs", effect: "written" },
        { path: "packages/web/disciplines.eslint.mjs", effect: "written" },
      ],
    });
  });

  it("leaves a current root projection unchanged and writes the package slice that is out of date", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const authorisedFactory = createAuthorisedFactory({ classSyntax: classSyntax.value });
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "disciplines.eslint.mjs",
      packageFactory: "packages/a/src/factory.ts",
      packageAConfig: "packages/a/eslint.config.mjs",
    } as const;
    assert(isEveryValue(built, isRepoPath));
    const { projectionFile, packageFactory, packageAConfig } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    fileText.exists.mockReturnValue("present");
    fileText.read
      .mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/disciplines.json", detail: "absent" },
      })
      .mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/repo/node_modules/eslint/package.json",
          detail: "absent",
        },
      })
      .mockReturnValueOnce({ outcome: "ok", value: ROOT_PROJECTION_WITH_PACKAGE_LOCATION })
      .mockReturnValueOnce({ outcome: "ok", value: "export default [];\n" })
      .mockReturnValueOnce({ outcome: "ok", value: ROOT_PROJECTION_WITH_PACKAGE_LOCATION })
      .mockReturnValueOnce({ outcome: "ok", value: "export default [];\n" });
    const projection = createProjection({ projectionFile, fileText });
    const request = {
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [packageAConfig],
        records: [{ ...authorisedFactory, file: packageFactory }],
      }),
      repoRoot,
      installRoot,
    };

    const prepared = await projection.prepare(request);

    const writes = fileText.write.mock.calls;

    expect({ prepared, writes }).toEqual({
      prepared: {
        outcome: "ok",
        value: [
          { path: "disciplines.eslint.mjs", effect: "unchanged" },
          { path: "packages/a/disciplines.eslint.mjs", effect: "written" },
        ],
      },
      writes: [[{ path: "/repo/packages/a/disciplines.eslint.mjs", text: PACKAGE_A_SLICE }]],
    });
  });

  it("writes and removes nothing when one slice cannot be read", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const built = {
      projectionFile: "disciplines.eslint.mjs",
      packageAConfig: "packages/a/eslint.config.mjs",
      oldSliceFile: "packages/old/disciplines.eslint.mjs",
    } as const;
    assert(isEveryValue(built, isRepoPath));
    const { projectionFile, packageAConfig, oldSliceFile } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("present");
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unreadable",
        path: "/repo/packages/a/disciplines.eslint.mjs",
        detail: "EACCES",
      },
    });
    const write = vi.fn<FileTextPort["write"]>();
    const remove = vi.fn();
    const projection = createVersionOneProjectionPort({
      projectionFile,
      fileText: { exists, read, write },
      fileRemoval: { remove },
      path: POSIX_PATH,
      moduleExtension: ".ts",
    });
    const request = {
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [packageAConfig, oldSliceFile],
        records: [],
      }),
      ...ROOTS,
    };

    const prepared = await projection.prepare(request);

    expect({ prepared, writes: write.mock.calls, removals: remove.mock.calls }).toEqual({
      prepared: {
        outcome: "failed",
        error: [
          {
            kind: "file-unreadable",
            file: "packages/a/disciplines.eslint.mjs",
            detail: "EACCES",
          },
        ],
      },
      writes: [],
      removals: [],
    });
  });
});

describe("createVersionOneProjectionPort", () => {
  it("names the projection file it is handed and each selected clause's legacy rule without reading the file or writing", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const forOf = createClauseAddress("CD-15#for-of");
    assert(forOf.outcome === "ok");
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("team.eslint.mjs");
    assert(built.outcome === "ok");
    const projectionFile = built.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const write = vi.fn();
    const remove = vi.fn();
    const projection = createVersionOneProjectionPort({
      projectionFile,
      fileText: {
        exists: () => "absent",
        read: ({ path }) => ({
          outcome: "failed",
          error: { kind: "unreadable", path, detail: "absent" },
        }),
        write,
      },
      fileRemoval: { remove },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      moduleExtension: ".ts",
    });

    const inspection = projection.inspect({
      declaredConfigRoots: [],
      trackedPaths: [],
      clauses: [
        { ...createClassClause({ classSyntax: classSyntax.value }), edition: firstEdition.value },
        { ...createLoopsClause({ forOf: forOf.value }), edition: firstEdition.value },
      ],
      records: [],
      repoRoot,
      installRoot,
    });

    await expect(inspection).resolves.toEqual({
      outcome: "ok",
      value: {
        files: [projectionFile],
        clauseRuleIds: [
          { clause: classSyntax.value, ruleId: "hone/no-class-authoring" },
          { clause: forOf.value, ruleId: "loops/no-for-of" },
        ],
      },
    });
    expect(write).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it("prepares the projection at the file it is handed", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("team.eslint.mjs");
    assert(built.outcome === "ok");
    const projectionFile = built.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createVersionOneProjectionPort({
      projectionFile,
      fileText: {
        exists: () => "absent",
        read: ({ path }) => ({
          outcome: "failed",
          error: { kind: "unreadable", path, detail: "absent" },
        }),
        write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
      },
      fileRemoval: { remove: vi.fn() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      moduleExtension: ".ts",
    });

    const prepared = await projection.prepare({
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    expect(prepared).toEqual({
      outcome: "ok",
      value: [{ path: projectionFile, effect: "written" }],
    });
  });
});

describe("createVersionOneProjectionPort mapping a version 1 projection's imports", () => {
  it("replaces a version 1 plugin import with the planned namespace's own import, relative to the projection's folder, keeping the rest of the text", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const packageASliceFile = built.value;
    const handed = createRepoPath("disciplines.eslint.mjs");
    assert(handed.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createVersionOneProjectionPort({
      projectionFile: handed.value,
      fileText: {
        exists: () => "absent",
        read: ({ path }) => ({
          outcome: "failed",
          error: { kind: "unreadable", path, detail: "absent" },
        }),
        write: vi.fn(),
      },
      fileRemoval: { remove: vi.fn() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      moduleExtension: ".ts",
    });
    const defaultExport = "export default [{ plugins: { hone: piece0 } }];\n";

    const mapped = await projection.mapImportsToVersionTwo({
      projection: {
        ...createProjectRequest({
          classSyntax: classSyntax.value,
          edition: firstEdition.value,
          trackedPaths: [],
          records: [],
        }),
        repoRoot,
        installRoot,
      },
      file: packageASliceFile,
      text: `import piece0 from "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js";\n${defaultExport}`,
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        text: 'import piece0 from "../../node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";\nexport default [{ plugins: { hone: piece0 } }];\n',
        droppedNamespaces: [],
      },
    });
  });

  it("replaces a version 1 plugin import whose namespace draws on two modules with the namespace plugin created from both, imported relative to the projection's folder", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const classClause = createClassClause({ classSyntax });
    const loopsClause = createLoopsClause({ forOf });
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const packageASliceFile = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(packageASliceFile.outcome === "ok");
    const handed = createRepoPath("disciplines.eslint.mjs");
    assert(handed.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createVersionOneProjectionPort({
      projectionFile: handed.value,
      fileText: {
        exists: () => "absent",
        read: ({ path }) => ({
          outcome: "failed",
          error: { kind: "unreadable", path, detail: "absent" },
        }),
        write: vi.fn(),
      },
      fileRemoval: { remove: vi.fn() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      moduleExtension: ".ts",
    });
    const defaultExport = "export default [{ plugins: { hone: piece0 } }];\n";
    const loopsInHone: RunnerClause = {
      ...loopsClause,
      edition: firstEdition.value,
      settings: {
        pluginNamespace: "hone",
        pluginModule: "loops/loops.eslint-plugin.ts",
        rule: "no-for-of",
      },
    };
    const versionTwoText = `import piece0_create from "../../node_modules/@hailstails/hone/src/namespace-plugin.ts";
import piece0_0 from "../../node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";
import piece0_1 from "../../node_modules/@hailstails/hone/mechanisms/eslint/CD-15/loops/loops.eslint-plugin.ts";
const piece0 = piece0_create({ namespace: "hone", rules: { "no-class-authoring": piece0_0.rules["no-class-authoring"], "no-for-of": piece0_1.rules["no-for-of"] } });
export default [{ plugins: { hone: piece0 } }];
`;

    const mapped = await projection.mapImportsToVersionTwo({
      projection: {
        ...createProjectRequest({
          classSyntax,
          edition: firstEdition.value,
          trackedPaths: [],
          records: [],
        }),
        repoRoot,
        installRoot,
        clauses: [{ ...classClause, edition: firstEdition.value }, loopsInHone],
      },
      file: packageASliceFile.value,
      text: `import piece0 from "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js";\n${defaultExport}`,
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: { text: versionTwoText, droppedNamespaces: [] },
    });
  });

  it("binds a version 1 namespace that no planned clause holds to an empty namespace plugin and names it as dropped", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const projectionFile = built.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createVersionOneProjectionPort({
      projectionFile,
      fileText: {
        exists: () => "absent",
        read: ({ path }) => ({
          outcome: "failed",
          error: { kind: "unreadable", path, detail: "absent" },
        }),
        write: vi.fn(),
      },
      fileRemoval: { remove: vi.fn() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      moduleExtension: ".ts",
    });

    const mapped = await projection.mapImportsToVersionTwo({
      projection: {
        ...createProjectRequest({
          classSyntax: classSyntax.value,
          edition: firstEdition.value,
          trackedPaths: [],
          records: [],
        }),
        repoRoot,
        installRoot,
      },
      file: projectionFile,
      text: 'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";\n',
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        text: 'import piece0_create from "./node_modules/@hailstails/hone/src/namespace-plugin.ts";\nconst piece0 = piece0_create({ namespace: "hone-cd2", rules: {  } });\n',
        droppedNamespaces: ["hone-cd2"],
      },
    });
  });

  it("returns a projection with no version 1 plugin import as it was, planning nothing", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    assert(isEveryValue(ROOTS, isAbsolutePath));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const projectionFile = built.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createVersionOneProjectionPort({
      projectionFile,
      fileText: {
        exists: () => "absent",
        read: ({ path }) => ({
          outcome: "failed",
          error: { kind: "unreadable", path, detail: "absent" },
        }),
        write: vi.fn(),
      },
      fileRemoval: { remove: vi.fn() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      moduleExtension: ".ts",
    });
    const text = 'import tseslint from "typescript-eslint";\nexport default [];\n';

    const mapped = await projection.mapImportsToVersionTwo({
      projection: {
        ...createProjectRequest({
          classSyntax: classSyntax.value,
          edition: firstEdition.value,
          trackedPaths: [],
          records: [],
        }),
        repoRoot,
        installRoot,
        clauses: [],
      },
      file: projectionFile,
      text,
    });

    expect(mapped).toEqual({ outcome: "ok", value: { text, droppedNamespaces: [] } });
  });
});
