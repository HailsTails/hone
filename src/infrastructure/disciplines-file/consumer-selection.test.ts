import { assert, describe, expect, it, vi } from "vitest";

import type { PathPort } from "../../application/ports/host/path-port.ts";
import type { LocatedPieceFile } from "../../application/ports/rule-set/rule-set-files.ts";
import type { LoadFailure } from "../../domain/report/load-failure.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { Result } from "../../domain/result.ts";
import type { ClauseAddress } from "../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { EngineId } from "../../domain/rule-set/identifier-types.ts";
import type {
  ClauseDefinition,
  ClauseSettingDeclarations,
  DisciplineFile,
} from "../../domain/rule-set/rule-set-types.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type {
  ConsumerSelectionFile,
  RuleSetLocation,
} from "../../domain/settings/selection/selection-file.ts";
import { clauseEditionsSchema } from "../content-files/edition.ts";
import type { HeldResult, RuleSetFiles } from "../content-files/rule-sets/rule-set-files.ts";
import { clauseIdSchema, disciplineIdSchema } from "../hone-config-file/identifiers.ts";
import { createPathPort } from "../node/path-port.ts";
import { createSelectionRepository, ruleSetRootOf, selectionFrom } from "./consumer-selection.ts";

const REPO_ROOT = "/repo";
const INSTALL_ROOT = "/install";

const ROOTS = [REPO_ROOT, INSTALL_ROOT] as const;
const SELECTION_PATH = "/repo/disciplines.json";

const POSIX_PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const AUDIT = "walker";
const ESLINT = "eslint";

const ONE_EDITION = clauseEditionsSchema.parse(undefined);
const EDITIONS_ONE_AND_TWO = clauseEditionsSchema.parse(["1", "2"]);
const NO_DECLARATIONS: ClauseSettingDeclarations = {};

const mechanical = (request: {
  readonly id: string;
  readonly mechanisms: readonly EngineId[];
  readonly keyword: string;
}): ClauseDefinition => ({
  kind: "mechanical",
  id: clauseIdSchema.parse(request.id),
  mechanisms: request.mechanisms,
  anchor: { kind: "keyword", keyword: request.keyword },
  exceptions: "allowed",
  cases: { flag: [], allow: [] },
});

const auditClause = (id: string): ClauseDefinition =>
  mechanical({ id, mechanisms: [AUDIT], keyword: "class" });

const createJudgementClause = (id: string): ClauseDefinition => ({
  kind: "judgement",
  id: clauseIdSchema.parse(id),
  enforcedBy: "review",
});

const disciplineFile = (request: {
  readonly id: string;
  readonly clauses: readonly ClauseDefinition[];
}): DisciplineFile => ({
  version: 1,
  id: disciplineIdSchema.parse(request.id),
  clauses: request.clauses,
});

const pieceFile = (request: {
  readonly discipline: string;
  readonly mechanism: EngineId;
  readonly clauses: readonly LocatedPieceFile["clauses"][number][];
}): LocatedPieceFile => ({
  version: 1,
  discipline: disciplineIdSchema.parse(request.discipline),
  mechanism: request.mechanism,
  clauses: request.clauses,
});

const pieceClause = (request: {
  readonly clause: string;
  readonly pieceRoot: string;
  readonly settings: unknown;
  readonly clauseSettings: ClauseSettingDeclarations;
  readonly editions: LocatedPieceFile["clauses"][number]["editions"];
}): LocatedPieceFile["clauses"][number] => ({
  clause: clauseIdSchema.parse(request.clause),
  pieceRoot: request.pieceRoot,
  settings: request.settings,
  clauseSettings: request.clauseSettings,
  editions: request.editions,
});

const moduleClause = (request: {
  readonly clause: string;
  readonly module: string;
  readonly pieceRoot: string;
}): LocatedPieceFile["clauses"][number] =>
  pieceClause({
    clause: request.clause,
    pieceRoot: request.pieceRoot,
    settings: { module: request.module },
    clauseSettings: NO_DECLARATIONS,
    editions: ONE_EDITION,
  });

const CD_14 = disciplineFile({
  id: "CD-14",
  clauses: [
    auditClause("class-syntax"),
    auditClause("abstract-syntax"),
    createJudgementClause("library-construction"),
  ],
});

const CD_14_WITH_THREE_MECHANICAL = disciplineFile({
  id: "CD-14",
  clauses: [
    auditClause("class-syntax"),
    auditClause("abstract-syntax"),
    auditClause("decorator-syntax"),
    createJudgementClause("library-construction"),
  ],
});

const CD_14_PIECE = pieceFile({
  discipline: "CD-14",
  mechanism: AUDIT,
  clauses: [
    moduleClause({
      pieceRoot: "/install/src/infrastructure/engines/walker/CD-14",
      clause: "class-syntax",
      module: "class-syntax.ts",
    }),
    moduleClause({
      pieceRoot: "/install/src/infrastructure/engines/walker/CD-14",
      clause: "abstract-syntax",
      module: "abstract-syntax.ts",
    }),
  ],
});

const CD_14_ON_TWO_MECHANISMS = disciplineFile({
  id: "CD-14",
  clauses: [
    mechanical({ id: "class-syntax", mechanisms: [AUDIT, ESLINT], keyword: "class" }),
    mechanical({ id: "abstract-syntax", mechanisms: [AUDIT, ESLINT], keyword: "class" }),
  ],
});

const CD_14_ESLINT_PIECE = pieceFile({
  discipline: "CD-14",
  mechanism: ESLINT,
  clauses: [
    pieceClause({
      pieceRoot: "/install/src/infrastructure/engines/eslint/CD-14",
      clause: "abstract-syntax",
      settings: { rule: "no-abstract" },
      clauseSettings: NO_DECLARATIONS,
      editions: ONE_EDITION,
    }),
  ],
});

const CD_14_WITHOUT_CLASS_SYNTAX_PIECE = pieceFile({
  discipline: "CD-14",
  mechanism: AUDIT,
  clauses: [
    moduleClause({
      pieceRoot: "/install/src/infrastructure/engines/walker/CD-14",
      clause: "abstract-syntax",
      module: "abstract-syntax.ts",
    }),
  ],
});

const TEAM_CD_14 = disciplineFile({
  id: "CD-14",
  clauses: [mechanical({ id: "class-syntax", mechanisms: [AUDIT], keyword: "enum" })],
});

const TEAM_CD_14_PIECE = pieceFile({
  discipline: "CD-14",
  mechanism: AUDIT,
  clauses: [
    moduleClause({
      pieceRoot: "/repo/team-rules/mechanisms/audit/CD-14",
      clause: "class-syntax",
      module: "team-class-syntax.ts",
    }),
  ],
});

const TM_1 = disciplineFile({ id: "TM-1", clauses: [auditClause("no-tmp-files")] });

const TM_1_PIECE = pieceFile({
  discipline: "TM-1",
  mechanism: AUDIT,
  clauses: [
    moduleClause({
      pieceRoot: "/repo/team-rules/mechanisms/audit/TM-1",
      clause: "no-tmp-files",
      module: "no-tmp-files.ts",
    }),
  ],
});

const CD_14_SETTABLE_PIECE = pieceFile({
  discipline: "CD-14",
  mechanism: AUDIT,
  clauses: [
    pieceClause({
      pieceRoot: "/install/src/infrastructure/engines/walker/CD-14",
      clause: "class-syntax",
      settings: { module: "class-syntax.ts" },
      clauseSettings: {
        allowedNames: { default: [] },
        style: { default: "plain", choices: ["plain", "strict"] },
      },
      editions: ONE_EDITION,
    }),
    moduleClause({
      pieceRoot: "/install/src/infrastructure/engines/walker/CD-14",
      clause: "abstract-syntax",
      module: "abstract-syntax.ts",
    }),
  ],
});

const CD_14_EDITIONED_PIECE = pieceFile({
  discipline: "CD-14",
  mechanism: AUDIT,
  clauses: [
    pieceClause({
      pieceRoot: "/install/src/infrastructure/engines/walker/CD-14",
      clause: "class-syntax",
      settings: { module: "class-syntax.ts" },
      clauseSettings: { style: { default: "plain", choices: ["plain", "strict"] } },
      editions: EDITIONS_ONE_AND_TWO,
    }),
    moduleClause({
      pieceRoot: "/install/src/infrastructure/engines/walker/CD-14",
      clause: "abstract-syntax",
      module: "abstract-syntax.ts",
    }),
  ],
});

const CD_6 = disciplineFile({
  id: "CD-6",
  clauses: [mechanical({ id: "naming-convention", mechanisms: [ESLINT], keyword: "class" })],
});

const CD_6_PIECE = pieceFile({
  discipline: "CD-6",
  mechanism: ESLINT,
  clauses: [
    pieceClause({
      pieceRoot: "/install/src/infrastructure/engines/eslint/CD-6",
      clause: "naming-convention",
      settings: {},
      clauseSettings: NO_DECLARATIONS,
      editions: ONE_EDITION,
    }),
  ],
});

const TD_1 = disciplineFile({ id: "TD-1", clauses: [auditClause("x")] });

const TD_1_PIECE = pieceFile({
  discipline: "TD-1",
  mechanism: AUDIT,
  clauses: [
    pieceClause({
      pieceRoot: "/install/src/infrastructure/engines/walker/TD-1",
      clause: "x",
      settings: { module: "x.ts" },
      clauseSettings: { limit: { default: 3 } },
      editions: ONE_EDITION,
    }),
  ],
});

const present = <File>(file: File): HeldResult<File> => ({
  outcome: "ok",
  value: { held: "present", file },
});

const ABSENT: HeldResult<never> = { outcome: "ok", value: { held: "absent" } };

const NO_CHECKS: ReturnType<RuleSetFiles["checks"]> = { outcome: "ok", value: [] };

const disciplineReads = (
  first: HeldResult<DisciplineFile>,
  second: HeldResult<DisciplineFile> = first,
) => vi.fn<RuleSetFiles["discipline"]>().mockReturnValueOnce(first).mockReturnValueOnce(second);

const pieceReads = (
  first: HeldResult<LocatedPieceFile>,
  second: HeldResult<LocatedPieceFile> = first,
) => vi.fn<RuleSetFiles["piece"]>().mockReturnValueOnce(first).mockReturnValueOnce(second);

const rulesReturning = (request: {
  readonly disciplines: readonly [HeldResult<DisciplineFile>, HeldResult<DisciplineFile>?];
  readonly pieces: readonly [HeldResult<LocatedPieceFile>, HeldResult<LocatedPieceFile>?];
  readonly runner: "present" | "absent";
}) => {
  const [firstDiscipline, secondDiscipline] = request.disciplines;
  const [firstPiece, secondPiece] = request.pieces;
  return {
    discipline: disciplineReads(firstDiscipline, secondDiscipline),
    piece: pieceReads(firstPiece, secondPiece),
    checks: vi.fn<RuleSetFiles["checks"]>().mockReturnValue(NO_CHECKS),
    runner: vi.fn<RuleSetFiles["runner"]>().mockReturnValue(request.runner),
  };
};

const installRules = () =>
  rulesReturning({
    disciplines: [present(CD_14)],
    pieces: [present(CD_14_PIECE)],
    runner: "present",
  });

const settableRules = () =>
  rulesReturning({
    disciplines: [present(CD_14)],
    pieces: [present(CD_14_SETTABLE_PIECE)],
    runner: "present",
  });

const editionedRules = () =>
  rulesReturning({
    disciplines: [present(CD_14)],
    pieces: [present(CD_14_EDITIONED_PIECE)],
    runner: "present",
  });

const listingRules = (
  first: HeldResult<DisciplineFile>,
  second: HeldResult<DisciplineFile> = first,
) => ({
  discipline: disciplineReads(first, second),
  piece: vi.fn<RuleSetFiles["piece"]>(),
  checks: vi.fn<RuleSetFiles["checks"]>(),
  runner: vi.fn<RuleSetFiles["runner"]>().mockReturnValue("absent"),
});

const createClassSyntaxBinding = (request: { readonly classSyntax: ClauseAddress }) => ({
  mechanism: "walker",
  clause: {
    address: request.classSyntax,
    anchor: { kind: "keyword", keyword: "class" },
    pieceRoot: "/install/src/infrastructure/engines/walker/CD-14",
    settings: { module: "class-syntax.ts" },
    clauseSettings: {},
    edition: "1",
  },
});

const SYNTAX_ADDRESSES = ["CD-14#class-syntax", "CD-14#abstract-syntax"] as const;

describe("selectionFrom selecting clauses", () => {
  it("selects a named clause from a declared rule set", () => {
    const teamNoTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(teamNoTmpFiles.outcome === "ok");
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamRules = createRepoPath("team-rules");
    assert(teamRules.outcome === "ok");
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [[teamRuleSet.value, { location: "folder", path: teamRules.value }]],
      clauses: [[teamNoTmpFiles.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rulesReturning({
        disciplines: [present(TM_1)],
        pieces: [present(TM_1_PIECE)],
        runner: "present",
      }),
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    assert(reading.outcome === "ok");
    expect({
      selection: reading.value.selection,
      clauseRoots: reading.value.clauseRoots,
      eslintConfigRoots: reading.value.eslintConfigRoots,
      excluded: reading.value.excluded,
      fileExceptionWhyChains: reading.value.fileExceptionWhyChains,
    }).toEqual({
      selection: {
        selected: [{ address: teamNoTmpFiles.value, mechanism: "walker", exceptions: "allowed" }],
        uncovered: [],
        notAdopted: [],
        notRun: [],
        editions: [],
      },
      clauseRoots: [{ clause: teamNoTmpFiles.value, ruleSetRoot: "/repo/team-rules", checks: [] }],
      eslintConfigRoots: [],
      excluded: [],
      fileExceptionWhyChains: "required",
    });
  });

  it("binds a named clause to its mechanism at the rule set's piece root", () => {
    const teamNoTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(teamNoTmpFiles.outcome === "ok");
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamRules = createRepoPath("team-rules");
    assert(teamRules.outcome === "ok");
    const rules = rulesReturning({
      disciplines: [present(TM_1)],
      pieces: [present(TM_1_PIECE)],
      runner: "present",
    });
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [[teamRuleSet.value, { location: "folder", path: teamRules.value }]],
      clauses: [[teamNoTmpFiles.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    assert(reading.outcome === "ok");
    expect(reading.value.bindings).toEqual([
      {
        mechanism: "walker",
        clause: {
          address: teamNoTmpFiles.value,
          anchor: { kind: "keyword", keyword: "class" },
          pieceRoot: "/repo/team-rules/mechanisms/audit/TM-1",
          settings: { module: "no-tmp-files.ts" },
          clauseSettings: {},
          edition: "1",
        },
      },
    ]);
  });

  it("reads a named clause's discipline and piece from its rule set's root", () => {
    const teamNoTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(teamNoTmpFiles.outcome === "ok");
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamRules = createRepoPath("team-rules");
    assert(teamRules.outcome === "ok");
    const rules = rulesReturning({
      disciplines: [present(TM_1)],
      pieces: [present(TM_1_PIECE)],
      runner: "present",
    });
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [[teamRuleSet.value, { location: "folder", path: teamRules.value }]],
      clauses: [[teamNoTmpFiles.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect({
      disciplines: rules.discipline.mock.calls,
      pieces: rules.piece.mock.calls,
    }).toEqual({
      disciplines: [
        [{ ruleSetRoot: "/repo/team-rules", installRoot: "/install", discipline: "TM-1" }],
      ],
      pieces: [
        [
          {
            ruleSetRoot: "/repo/team-rules",
            installRoot: "/install",
            discipline: TM_1,
            mechanism: "walker",
          },
        ],
      ],
    });
  });

  it("carries what the document excludes, the ESLint config roots and the why-chain rule onto the reading", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const paths = everyOk({
      entries: ["vendor", "src/generated.ts", "packages/a"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [vendor, generated, a] = paths.value;
    const rules = installRules();
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[classSyntax.value, { state: "run", mechanism: "walker" }]],
      exclude: [vendor, generated],
      eslintConfigRoots: [a],
      fileExceptionWhyChains: "optional",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: {
        excluded: ["vendor", "src/generated.ts"],
        eslintConfigRoots: ["packages/a"],
        fileExceptionWhyChains: "optional",
      },
    });
  });

  it("roots a named rule set declared as . at the repo root", () => {
    const teamNoTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(teamNoTmpFiles.outcome === "ok");
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const piece = pieceFile({
      discipline: "TM-1",
      mechanism: "walker",
      clauses: [
        moduleClause({
          pieceRoot: "/repo/mechanisms/audit/TM-1",
          clause: "no-tmp-files",
          module: "no-tmp-files.ts",
        }),
      ],
    });
    const rules = rulesReturning({
      disciplines: [present(TM_1)],
      pieces: [present(piece)],
      runner: "present",
    });
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [[teamRuleSet.value, { location: "repo-root" }]],
      clauses: [[teamNoTmpFiles.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: { bindings: [{ clause: { pieceRoot: "/repo/mechanisms/audit/TM-1" } }] },
    });
    expect(rules.discipline.mock.calls).toEqual([
      [{ ruleSetRoot: "/repo", installRoot: "/install", discipline: "TM-1" }],
    ]);
  });

  it("roots each clause with the checks its rule set gives it", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = {
      ...installRules(),
      checks: vi.fn<RuleSetFiles["checks"]>().mockReturnValueOnce({
        outcome: "ok",
        value: [{ name: "class-keyword", symptom: { name: "authored-class-or-this" } }],
      }),
    };
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[classSyntax.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: {
        clauseRoots: [
          {
            clause: classSyntax.value,
            ruleSetRoot: "/install",
            checks: [{ name: "class-keyword", symptom: { name: "authored-class-or-this" } }],
          },
        ],
      },
    });
    expect(rules.checks).toHaveBeenCalledExactlyOnceWith({
      installRoot: "/install",
      clause: classSyntax.value,
    });
  });

  it("fails as the rule set fails when a clause's checks cannot be read", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = {
      ...installRules(),
      checks: vi.fn<RuleSetFiles["checks"]>().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "file-unreadable", path: "/install/names.json", detail: "EACCES" },
      }),
    };
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[classSyntax.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/install/names.json", detail: "EACCES" },
    });
  });

  it("lists the unlisted mechanical clauses of an adopted discipline as uncovered, never its judgement clauses", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classSyntaxBinding = createClassSyntaxBinding({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = installRules();
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[classSyntax.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        selection: {
          selected: [{ address: classSyntax.value, mechanism: "walker", exceptions: "allowed" }],
          uncovered: [{ ruleSet: "hone", discipline: "CD-14", clause: "abstract-syntax" }],
          notAdopted: [],
          notRun: [],
          editions: [],
        },
        bindings: [classSyntaxBinding],
        eslintConfigRoots: [],
        clauseRoots: [{ clause: classSyntax.value, ruleSetRoot: "/install", checks: [] }],
        excluded: [],
        fileExceptionWhyChains: "required",
      },
    });
  });

  it("lists an unlisted mechanical clause once when two clauses of its discipline are selected", () => {
    const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, abstractSyntax] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = rulesReturning({
      disciplines: [present(CD_14_WITH_THREE_MECHANICAL)],
      pieces: [present(CD_14_PIECE)],
      runner: "present",
    });
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [
        [classSyntax, { state: "run", mechanism: "walker" }],
        [abstractSyntax, { state: "run", mechanism: "walker" }],
      ],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: {
        selection: {
          uncovered: [{ ruleSet: "hone", discipline: "CD-14", clause: "decorator-syntax" }],
        },
      },
    });
  });

  it("adopts no discipline none of whose clauses is listed", () => {
    const teamNoTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(teamNoTmpFiles.outcome === "ok");
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamRules = createRepoPath("team-rules");
    assert(teamRules.outcome === "ok");
    const rules = rulesReturning({
      disciplines: [present(TM_1)],
      pieces: [present(TM_1_PIECE)],
      runner: "present",
    });
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [[teamRuleSet.value, { location: "folder", path: teamRules.value }]],
      clauses: [[teamNoTmpFiles.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject({ outcome: "ok", value: { selection: { uncovered: [] } } });
  });
});

describe("selectionFrom refusing a selection the rule sets cannot meet", () => {
  it("is unknown-rule-set for a clause naming a rule set the file does not declare", () => {
    const teamNoTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(teamNoTmpFiles.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = listingRules(ABSENT);
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[teamNoTmpFiles.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "unknown-rule-set", name: "team" },
    });
  });

  it("is unknown-discipline for a discipline the rule set does not hold", () => {
    const cd99ClassSyntax = createClauseAddress("CD-99#class-syntax");
    assert(cd99ClassSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = listingRules(ABSENT);
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[cd99ClassSyntax.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "unknown-discipline", address: "CD-99#class-syntax" },
    });
  });

  it("is unknown-clause for a clause the discipline does not declare", () => {
    const noSuchClause = createClauseAddress("CD-14#no-such-clause");
    assert(noSuchClause.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = listingRules(present(CD_14));
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[noSuchClause.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "unknown-clause", address: "CD-14#no-such-clause" },
    });
  });

  it("is judgement-clause-selected for a judgement clause", () => {
    const libraryConstruction = createClauseAddress("CD-14#library-construction");
    assert(libraryConstruction.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = listingRules(present(CD_14));
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[libraryConstruction.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "judgement-clause-selected", address: "CD-14#library-construction" },
    });
  });

  it("is mechanism-not-allowed for a mechanism the clause does not list", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = listingRules(present(CD_14));
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[classSyntax.value, { state: "run", mechanism: "eslint" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "mechanism-not-allowed", address: "CD-14#class-syntax", mechanism: "eslint" },
    });
  });

  it("is runner-missing when the mechanism's runner module is absent from the install", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = listingRules(present(CD_14));
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[classSyntax.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "runner-missing", mechanism: "walker" },
    });
  });

  it("is piece-missing when the clause's rule set has no piece for the mechanism and discipline", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = rulesReturning({
      disciplines: [present(CD_14)],
      pieces: [ABSENT],
      runner: "present",
    });
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[classSyntax.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "piece-missing", address: "CD-14#class-syntax", mechanism: "walker" },
    });
  });

  it("is piece-missing when the piece has no entry for the clause", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = rulesReturning({
      disciplines: [present(CD_14)],
      pieces: [present(CD_14_WITHOUT_CLASS_SYNTAX_PIECE)],
      runner: "present",
    });
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[classSyntax.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "piece-missing", address: "CD-14#class-syntax", mechanism: "walker" },
    });
  });

  it("carries a selected discipline file's refusal as rule-set-invalid", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = listingRules({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: "/install/rules/CD-14/discipline.json",
        detail: "the file names discipline CD-15, not CD-14",
      },
    });
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[classSyntax.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: "/install/rules/CD-14/discipline.json",
        detail: "the file names discipline CD-15, not CD-14",
      },
    });
  });
});

describe("selectionFrom with clauseSettings", () => {
  const boundWith = (clauseSettings: unknown) => ({
    outcome: "ok",
    value: {
      bindings: [
        { clause: { settings: { module: "class-syntax.ts" }, clauseSettings } },
        { clause: { settings: { module: "abstract-syntax.ts" }, clauseSettings: {} } },
      ],
    },
  });

  it("delivers the piece's declared defaults beside its untouched mechanism settings when disciplines.json sets none", () => {
    const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, abstractSyntax] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = settableRules();
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [
        [classSyntax, { state: "run", mechanism: "walker" }],
        [abstractSyntax, { state: "run", mechanism: "walker" }],
      ],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject(boundWith({ allowedNames: [], style: "plain" }));
  });

  it("replaces only the declared keys disciplines.json gives", () => {
    const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, abstractSyntax] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = settableRules();
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [
        [classSyntax, { state: "run", mechanism: "walker" }],
        [abstractSyntax, { state: "run", mechanism: "walker" }],
      ],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [[classSyntax, { allowedNames: ["Widget"], style: "strict" }]],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject(boundWith({ allowedNames: ["Widget"], style: "strict" }));
  });

  it("settles a team rule set's clause from its own piece's declarations", () => {
    const teamX = createClauseAddress("team/TD-1#x");
    assert(teamX.outcome === "ok");
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamRules = createRepoPath("team-rules");
    assert(teamRules.outcome === "ok");
    const rules = rulesReturning({
      disciplines: [present(TD_1)],
      pieces: [present(TD_1_PIECE)],
      runner: "present",
    });
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [[teamRuleSet.value, { location: "folder", path: teamRules.value }]],
      clauses: [[teamX.value, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [[teamX.value, { limit: 5 }]],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: {
        bindings: [{ clause: { settings: { module: "x.ts" }, clauseSettings: { limit: 5 } } }],
      },
    });
  });

  it.each<{
    readonly name: string;
    readonly address: "CD-14#class-syntax" | "CD-14#abstract-syntax";
    readonly settings: ConsumerSelectionFile["clauseSettings"][number][1];
    readonly detail: string;
  }>([
    {
      name: "a key the piece does not declare",
      address: "CD-14#class-syntax",
      settings: { module: "elsewhere.ts" },
      detail:
        "clauseSettings for CD-14#class-syntax: its piece takes no module; it takes allowedNames, style",
    },
    {
      name: "a value of another JSON kind than the default",
      address: "CD-14#class-syntax",
      settings: { allowedNames: "Widget" },
      detail:
        "clauseSettings for CD-14#class-syntax: allowedNames must be an array, as its default is",
    },
    {
      name: "a value outside the declared choices",
      address: "CD-14#class-syntax",
      settings: { style: "loose" },
      detail: 'clauseSettings for CD-14#class-syntax: style must be one of "plain", "strict"',
    },
    {
      name: "settings for a clause whose piece declares none",
      address: "CD-14#abstract-syntax",
      settings: { limit: 1 },
      detail: "clauseSettings for CD-14#abstract-syntax: its piece takes no settings",
    },
  ])(
    "is file-malformed for $name, naming the clause, the key and what is accepted",
    ({ address, settings, detail }) => {
      const listed = createClauseAddress(address);
      assert(listed.outcome === "ok");
      const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [classSyntax, abstractSyntax] = addresses.value;
      const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const rules = settableRules();
      const file: ConsumerSelectionFile = {
        version: 1,
        ruleSets: [],
        clauses: [
          [classSyntax, { state: "run", mechanism: "walker" }],
          [abstractSyntax, { state: "run", mechanism: "walker" }],
        ],
        exclude: [],
        eslintConfigRoots: [],
        fileExceptionWhyChains: "required",
        reportOutput: "full",
        assessment: { forfeiture: "this-run" },
        clauseSettings: [[listed.value, settings]],
        checkEditions: "pinned",
      };

      const reading = selectionFrom({
        ruleSetFiles: rules,
        path: POSIX_PATH,
        repoRoot,
        installRoot,
        moduleExtension: ".ts",
        file,
        filePath: SELECTION_PATH,
      });

      expect(reading).toEqual({
        outcome: "failed",
        error: { kind: "file-malformed", path: SELECTION_PATH, detail },
      });
    },
  );

  it("refuses settings for Hone's ESLint naming clause, whose piece declares no keys, as file-malformed", () => {
    const namingConvention = createClauseAddress("CD-6#naming-convention");
    assert(namingConvention.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = rulesReturning({
      disciplines: [present(CD_6)],
      pieces: [present(CD_6_PIECE)],
      runner: "present",
    });
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[namingConvention.value, { state: "run", mechanism: "eslint" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [[namingConvention.value, { convention: "snake_case" }]],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: SELECTION_PATH,
        detail: "clauseSettings for CD-6#naming-convention: its piece takes no settings",
      },
    });
  });
});

describe("selectionFrom settling each clause's edition", () => {
  const ranEditions = (request: { readonly classSyntax: string; readonly style: string }) => ({
    outcome: "ok",
    value: {
      selection: {
        editions: [
          {
            address: { ruleSet: "hone", discipline: "CD-14", clause: "class-syntax" },
            mechanism: "walker",
            edition: request.classSyntax,
            latest: "2",
          },
        ],
      },
      bindings: [
        { clause: { clauseSettings: { style: request.style }, edition: request.classSyntax } },
        { clause: { clauseSettings: {}, edition: "1" } },
      ],
    },
  });

  it("runs each clause's default edition and reads only clauses with more than one edition", () => {
    const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, abstractSyntax] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = editionedRules();
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [
        [classSyntax, { state: "run", mechanism: "walker" }],
        [abstractSyntax, { state: "run", mechanism: "walker" }],
      ],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject(ranEditions({ classSyntax: "1", style: "plain" }));
  });

  it("runs the latest edition of every clause when checkEditions is latest", () => {
    const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, abstractSyntax] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = editionedRules();
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [
        [classSyntax, { state: "run", mechanism: "walker" }],
        [abstractSyntax, { state: "run", mechanism: "walker" }],
      ],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "latest",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject(ranEditions({ classSyntax: "2", style: "plain" }));
  });

  it("runs the edition a clause's settings give, keeping the piece's own settings apart", () => {
    const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, abstractSyntax] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = editionedRules();
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [
        [classSyntax, { state: "run", mechanism: "walker" }],
        [abstractSyntax, { state: "run", mechanism: "walker" }],
      ],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [[classSyntax, { edition: "2", style: "strict" }]],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject(ranEditions({ classSyntax: "2", style: "strict" }));
  });

  it("holds a clause to the edition its settings give when checkEditions is latest", () => {
    const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, abstractSyntax] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = editionedRules();
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [
        [classSyntax, { state: "run", mechanism: "walker" }],
        [abstractSyntax, { state: "run", mechanism: "walker" }],
      ],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [[classSyntax, { edition: "1" }]],
      checkEditions: "latest",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject(ranEditions({ classSyntax: "1", style: "plain" }));
  });

  it("accepts an edition for a clause whose piece declares no other settings", () => {
    const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, abstractSyntax] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = editionedRules();
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [
        [classSyntax, { state: "run", mechanism: "walker" }],
        [abstractSyntax, { state: "run", mechanism: "walker" }],
      ],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [[abstractSyntax, { edition: "1" }]],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject(ranEditions({ classSyntax: "1", style: "plain" }));
  });

  it("is file-malformed for an edition the piece does not declare, naming those it does", () => {
    const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, abstractSyntax] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = editionedRules();
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [
        [classSyntax, { state: "run", mechanism: "walker" }],
        [abstractSyntax, { state: "run", mechanism: "walker" }],
      ],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [[classSyntax, { edition: "3" }]],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: SELECTION_PATH,
        detail: 'clauseSettings for CD-14#class-syntax: edition must be one of "1", "2"',
      },
    });
  });
});

describe("selectionFrom with clauses not adopted", () => {
  it("lists a not-adopted clause apart from the selected ones and binds no mechanism for it", () => {
    const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, abstractSyntax] = addresses.value;
    const classSyntaxBinding = createClassSyntaxBinding({ classSyntax });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = installRules();
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [
        [classSyntax, { state: "run", mechanism: "walker" }],
        [abstractSyntax, { state: "not-adopted" }],
      ],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: {
        selection: {
          selected: [{ address: classSyntax, mechanism: "walker", exceptions: "allowed" }],
          uncovered: [],
          notAdopted: [abstractSyntax],
        },
        bindings: [classSyntaxBinding],
      },
    });
  });

  it("reads no runner and no piece when no clause of a discipline is adopted", () => {
    const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, abstractSyntax] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = listingRules(present(CD_14));
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [
        [classSyntax, { state: "not-adopted" }],
        [abstractSyntax, { state: "not-adopted" }],
      ],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        selection: {
          selected: [],
          uncovered: [],
          notAdopted: [classSyntax, abstractSyntax],
          notRun: [],
          editions: [],
        },
        bindings: [],
        eslintConfigRoots: [],
        clauseRoots: [],
        excluded: [],
        fileExceptionWhyChains: "required",
      },
    });
    expect({
      pieces: rules.piece.mock.calls.length,
      runners: rules.runner.mock.calls.length,
    }).toEqual({ pieces: 0, runners: 0 });
  });

  it("still lists a clause missing from the selection as uncovered beside a not-adopted one", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = listingRules(present(CD_14_WITH_THREE_MECHANICAL));
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[classSyntax.value, { state: "not-adopted" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: {
        selection: {
          uncovered: [
            { ruleSet: "hone", discipline: "CD-14", clause: "abstract-syntax" },
            { ruleSet: "hone", discipline: "CD-14", clause: "decorator-syntax" },
          ],
          notAdopted: [classSyntax.value],
        },
      },
    });
  });

  it("reads a team rule set's not-adopted clause from its own discipline, reading no piece", () => {
    const teamNoTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(teamNoTmpFiles.outcome === "ok");
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamRules = createRepoPath("team-rules");
    assert(teamRules.outcome === "ok");
    const rules = listingRules(present(TM_1));
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [[teamRuleSet.value, { location: "folder", path: teamRules.value }]],
      clauses: [[teamNoTmpFiles.value, { state: "not-adopted" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: { selection: { notAdopted: [teamNoTmpFiles.value] }, bindings: [] },
    });
    expect(rules.piece).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "a clause its discipline does not declare",
      address: "CD-14#no-such-clause",
      read: present(CD_14),
      error: { kind: "unknown-clause", address: "CD-14#no-such-clause" },
    },
    {
      name: "a discipline the rule set does not hold",
      address: "CD-99#class-syntax",
      read: ABSENT,
      error: { kind: "unknown-discipline", address: "CD-99#class-syntax" },
    },
    {
      name: "a judgement clause",
      address: "CD-14#library-construction",
      read: present(CD_14),
      error: { kind: "judgement-clause-listed", address: "CD-14#library-construction" },
    },
    {
      name: "a rule set the file does not declare",
      address: "team/TM-1#no-tmp-files",
      read: present(CD_14),
      error: { kind: "unknown-rule-set", name: "team" },
    },
  ] as const)("refuses not adopting $name", ({ address, read, error }) => {
    const listed = createClauseAddress(address);
    assert(listed.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = listingRules(read);
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[listed.value, { state: "not-adopted" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({ outcome: "failed", error });
  });
});

describe("selectionFrom with clauses adopted but not run", () => {
  it("lists a not-run clause apart from the selected and not-adopted ones and binds no mechanism for it", () => {
    const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, abstractSyntax] = addresses.value;
    const classSyntaxBinding = createClassSyntaxBinding({ classSyntax });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = installRules();
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [
        [classSyntax, { state: "run", mechanism: "walker" }],
        [abstractSyntax, { state: "not-run" }],
      ],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: {
        selection: {
          selected: [{ address: classSyntax, mechanism: "walker", exceptions: "allowed" }],
          uncovered: [],
          notAdopted: [],
          notRun: [abstractSyntax],
          editions: [],
        },
        bindings: [classSyntaxBinding],
      },
    });
  });

  it("reads no runner and no piece when no clause of a discipline runs", () => {
    const addresses = everyOk({ entries: SYNTAX_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, abstractSyntax] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = listingRules(present(CD_14));
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [
        [classSyntax, { state: "not-run" }],
        [abstractSyntax, { state: "not-adopted" }],
      ],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        selection: {
          selected: [],
          uncovered: [],
          notAdopted: [abstractSyntax],
          notRun: [classSyntax],
          editions: [],
        },
        bindings: [],
        eslintConfigRoots: [],
        clauseRoots: [],
        excluded: [],
        fileExceptionWhyChains: "required",
      },
    });
    expect({
      pieces: rules.piece.mock.calls.length,
      runners: rules.runner.mock.calls.length,
    }).toEqual({ pieces: 0, runners: 0 });
  });

  it("still lists a clause missing from the selection as uncovered beside a not-run one", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = listingRules(present(CD_14_WITH_THREE_MECHANICAL));
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[classSyntax.value, { state: "not-run" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: {
        selection: {
          uncovered: [
            { ruleSet: "hone", discipline: "CD-14", clause: "abstract-syntax" },
            { ruleSet: "hone", discipline: "CD-14", clause: "decorator-syntax" },
          ],
          notRun: [classSyntax.value],
          editions: [],
        },
      },
    });
  });

  it.each([
    {
      name: "a clause its discipline does not declare",
      address: "CD-14#no-such-clause",
      error: { kind: "unknown-clause", address: "CD-14#no-such-clause" },
    },
    {
      name: "a judgement clause",
      address: "CD-14#library-construction",
      error: { kind: "judgement-clause-listed", address: "CD-14#library-construction" },
    },
    {
      name: "a rule set the file does not declare",
      address: "team/TM-1#no-tmp-files",
      error: { kind: "unknown-rule-set", name: "team" },
    },
  ] as const)("refuses not running $name", ({ address, error }) => {
    const listed = createClauseAddress(address);
    assert(listed.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const rules = listingRules(present(CD_14));
    const file: ConsumerSelectionFile = {
      version: 1,
      ruleSets: [],
      clauses: [[listed.value, { state: "not-run" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    };

    const reading = selectionFrom({
      ruleSetFiles: rules,
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      file,
      filePath: SELECTION_PATH,
    });

    expect(reading).toEqual({ outcome: "failed", error });
  });
});

const TEAM_FOLDER = "rules/team";

const createTeamRuleSets = (path: RepoPath): Readonly<Record<string, RuleSetLocation>> => ({
  team: { location: "folder", path },
});

const UNRESOLVABLE_PATH: PathPort = {
  ...POSIX_PATH,
  resolve: vi.fn<PathPort["resolve"]>().mockReturnValue({
    outcome: "failed",
    error: { kind: "working-directory-unusable", path: "/repo/rules/team" },
  }),
};

describe("ruleSetRootOf", () => {
  it("roots the hone rule set at the install root", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamFolder = createRepoPath(TEAM_FOLDER);
    assert(teamFolder.outcome === "ok");

    const root = ruleSetRootOf({
      ruleSet: "hone",
      ruleSets: createTeamRuleSets(teamFolder.value),
      repoRoot,
      installRoot,
      path: POSIX_PATH,
    });

    expect(root).toEqual({ outcome: "ok", value: "/install" });
  });

  it("roots a named rule set at the resolved join of the repo root and its declared directory", () => {
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamFolder = createRepoPath(TEAM_FOLDER);
    assert(teamFolder.outcome === "ok");

    const root = ruleSetRootOf({
      ruleSet: { name: teamRuleSet.value },
      ruleSets: createTeamRuleSets(teamFolder.value),
      repoRoot,
      installRoot,
      path: POSIX_PATH,
    });

    expect(root).toEqual({ outcome: "ok", value: "/repo/rules/team" });
  });

  it("is unknown-rule-set for a named rule set the consumer file does not declare", () => {
    const ghostRuleSet = createRuleSetName("ghost");
    assert(ghostRuleSet.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamFolder = createRepoPath(TEAM_FOLDER);
    assert(teamFolder.outcome === "ok");

    const root = ruleSetRootOf({
      ruleSet: { name: ghostRuleSet.value },
      ruleSets: createTeamRuleSets(teamFolder.value),
      repoRoot,
      installRoot,
      path: POSIX_PATH,
    });

    expect(root).toEqual({ outcome: "failed", error: { kind: "unknown-rule-set", name: "ghost" } });
  });

  it("is rule-set-invalid at the joined directory when a named rule set's directory resolves to no absolute path", () => {
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamFolder = createRepoPath(TEAM_FOLDER);
    assert(teamFolder.outcome === "ok");

    const root = ruleSetRootOf({
      ruleSet: { name: teamRuleSet.value },
      ruleSets: createTeamRuleSets(teamFolder.value),
      repoRoot,
      installRoot,
      path: UNRESOLVABLE_PATH,
    });

    expect(root).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: "/repo/rules/team",
        detail: "the directory of rule set team resolves to no absolute path",
      },
    });
  });
});

describe("createSelectionRepository", () => {
  it("reads the selection file it is handed and selects its clauses", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const selectionFile = vi
      .fn<() => Result<ConsumerSelectionFile, LoadFailure>>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: {
          version: 1,
          ruleSets: [],
          clauses: [],
          exclude: [vendor.value],
          eslintConfigRoots: [],
          fileExceptionWhyChains: "required",
          reportOutput: "full",
          assessment: { forfeiture: "this-run" },
          clauseSettings: [],
          checkEditions: "pinned",
        },
      });
    const repository = createSelectionRepository({
      ruleSetFiles: listingRules(ABSENT),
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      filePath: SELECTION_PATH,
      selectionFile,
    });

    const reading = repository.read();

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        selection: { selected: [], uncovered: [], notAdopted: [], notRun: [], editions: [] },
        bindings: [],
        eslintConfigRoots: [],
        clauseRoots: [],
        excluded: ["vendor"],
        fileExceptionWhyChains: "required",
      },
    });
    expect(selectionFile).toHaveBeenCalledOnce();
  });

  it("carries the selection file's read failure", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const repository = createSelectionRepository({
      ruleSetFiles: listingRules(ABSENT),
      path: POSIX_PATH,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      filePath: SELECTION_PATH,
      selectionFile: vi.fn<() => Result<ConsumerSelectionFile, LoadFailure>>().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "file-unreadable", path: SELECTION_PATH, detail: "ENOENT" },
      }),
    });

    const reading = repository.read();

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: SELECTION_PATH, detail: "ENOENT" },
    });
  });
});
