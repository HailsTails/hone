import { assert, describe, expect, it } from "vitest";

import type { Check } from "../../../domain/language-layer/symptom-catalogue.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../node/path-port.ts";
import {
  mapCarriedToUpgradeOutcome,
  mapVersionTwoUpgradeToOutcome,
} from "./upgrade-success-text.ts";

const REPO = "/repo";

const LOOPS_CLAUSE: ClauseAddress = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};

const LOOP_KEYWORD_LOOPS: Check = {
  name: "loops",
  symptom: { ruleSet: "hone", name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  clause: LOOPS_CLAUSE,
  engines: [{ name: "walker" }],
  forms: [],
  findingSpecifics: [],
};

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

describe("mapCarriedToUpgradeOutcome", () => {
  it("lists what was written, rewritten and removed, relative to the repository", () => {
    const roots = everyOk({
      entries: [
        REPO,
        "/repo/discipline-exceptions/cd-15.json",
        "/repo/disciplines.json",
        "/repo/discipline-exceptions",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repo, recordsFile, disciplinesJson, exceptions] = roots.value;
    const configPaths = everyOk({
      entries: [
        "hone.config.json",
        "hone-records/debt/loop-keyword.json",
        "eslint.config.mjs",
        "packages/a/eslint.config.mjs",
      ] as const,
      resolve: createRepoPath,
    });
    assert(configPaths.outcome === "ok");
    const [honeConfig, debtRecords, rootEslintConfig, packageEslintConfig] = configPaths.value;

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo,
      path: PATH,
      carried: {
        written: [honeConfig, debtRecords],
        replaced: [rootEslintConfig, packageEslintConfig],
        removed: {
          files: [recordsFile, disciplinesJson],
          folders: [exceptions],
        },
        records: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded from version 1\nwrote hone.config.json\nwrote hone-records/debt/loop-keyword.json\nrewrote eslint.config.mjs\nrewrote packages/a/eslint.config.mjs\nremoved discipline-exceptions/cd-15.json\nremoved disciplines.json\nremoved discipline-exceptions\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; this version's check passes\n",
    });
  });

  it("lists each record line after the removed files, counting the records written", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const sourcePaths = everyOk({
      entries: ["src/a.ts", "src/b.ts"] as const,
      resolve: createRepoPath,
    });
    assert(sourcePaths.outcome === "ok");
    const [srcA, srcB] = sourcePaths.value;

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [
          {
            recordKind: "file-carve-out",
            clause: LOOPS_CLAUSE,
            file: srcA,
            newKind: "debt",
            check: LOOP_KEYWORD_LOOPS,
            holding: "stated",
          },
          {
            recordKind: "authorised-location",
            clause: LOOPS_CLAUSE,
            file: srcB,
            newKind: "authorised-location",
            check: LOOP_KEYWORD_LOOPS,
            holding: "carried",
          },
        ],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded from version 1\nfile-carve-out CD-15#loops src/a.ts -> debt loop-keyword#loops\nauthorised-location CD-15#loops src/b.ts -> authorised-location loop-keyword#loops\ncarried loop-keyword#loops src/b.ts\nupgrade: records written 2, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; this version's check passes\n",
    });
  });

  it("lists each mention of a version 1 file, then each file it could not read for mentions, after the record lines", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: [
        "hone.config.json",
        "src/a.ts",
        ".github/workflows/ci.yml",
        "package.json",
        "vendor/lib",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeConfig, srcA, ciWorkflow, packageJson, vendorLib] = paths.value;

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [honeConfig],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [
          {
            recordKind: "file-carve-out",
            clause: LOOPS_CLAUSE,
            file: srcA,
            newKind: "debt",
            check: LOOP_KEYWORD_LOOPS,
            holding: "stated",
          },
        ],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          projected: [],
        },
        mentions: [
          { file: ciWorkflow, line: 12 },
          { file: packageJson, line: 4 },
        ],
        unread: [{ file: vendorLib, detail: "EISDIR: illegal operation on a directory" }],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded from version 1\nwrote hone.config.json\nfile-carve-out CD-15#loops src/a.ts -> debt loop-keyword#loops\nmention .github/workflows/ci.yml:12\nmention package.json:4\nmention-unread vendor/lib EISDIR: illegal operation on a directory\nupgrade: records written 1, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; this version's check passes\n",
    });
  });

  it("lists each carried record the record commands removed, after the mentions, and counts it", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: [
        "hone-records/authorised-locations/loop-keyword.json",
        "src/b.ts",
        "package.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [locationRecords, srcB, packageJson] = paths.value;

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [],
        commandsDone: {
          removedCarried: [
            {
              place: {
                file: locationRecords,
                index: 0,
              },
              record: {
                kind: "authorised-location",
                symptom: LOOP_KEYWORD_LOOPS.symptom,
                reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
                file: srcB,
                holding: {
                  held: "carried",
                  entry: {},
                  lacks: ["case"],
                  standing: { judgement: "unjudged", cause: "base-not-measured" },
                  binding: {},
                },
              },
            },
          ],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          projected: [],
        },
        mentions: [{ file: packageJson, line: 4 }],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded from version 1\nmention package.json:4\nremoved loop-keyword#loops authorised-location src/b.ts carried: it answers nothing\nupgrade: records written 0, carried records removed 1, debt recorded 0, debt pruned 0, debt recounted 0; this version's check passes\n",
    });
  });

  it("lists the debt the record commands recorded, after the mentions, and counts none that was already recorded", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: [
        "src/c.ts",
        "src/a.ts",
        "hone-records/debt/loop-keyword.json",
        "package.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcC, srcA, debtRecords, packageJson] = paths.value;

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [
            {
              address: "loop-keyword#loops",
              file: srcC,
              ruleSet: TOOL_RULE_SET,
              effect: "recorded",
              findings: 1,
            },
            {
              address: "loop-keyword#loops",
              file: srcA,
              ruleSet: TOOL_RULE_SET,
              effect: "already-recorded",
              heldIn: debtRecords,
            },
          ],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          projected: [],
        },
        mentions: [{ file: packageJson, line: 4 }],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded from version 1\nmention package.json:4\nloop-keyword#loops recorded src/c.ts\nupgrade: records written 0, carried records removed 0, debt recorded 1, debt pruned 0, debt recounted 0; this version's check passes\n",
    });
  });

  it("lists the debt the record commands pruned, after the mentions, and counts each", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: ["hone-records/debt/loop-keyword.json", "src/gone.ts", "package.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [debtRecords, srcGone, packageJson] = paths.value;

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [
            {
              place: { file: debtRecords, index: 1 },
              debt: {
                kind: "debt",
                symptom: LOOP_KEYWORD_LOOPS.symptom,
                reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
                file: srcGone,
                holding: { held: "stated" },
              },
              reason: "file-gone",
            },
          ],
          prunedRecords: [],
          recountedDebt: [],
          projected: [],
        },
        mentions: [{ file: packageJson, line: 4 }],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded from version 1\nmention package.json:4\nloop-keyword#loops removed src/gone.ts: stale, its file is no longer in the repository\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 1, debt recounted 0; this version's check passes\n",
    });
  });

  it("lists the debt counts the record commands lowered and each file they projected, after the mentions", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: [
        "hone-records/debt/loop-keyword.json",
        "src/a.ts",
        "hone.eslint.mjs",
        "package.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [debtRecords, srcA, honeProjection, packageJson] = paths.value;

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [
            {
              place: { file: debtRecords, index: 0 },
              debt: {
                kind: "debt",
                symptom: LOOP_KEYWORD_LOOPS.symptom,
                reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
                file: srcA,
                findings: 3,
                holding: { held: "stated" },
              },
              findings: 2,
            },
          ],
          projected: [honeProjection],
        },
        mentions: [{ file: packageJson, line: 4 }],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded from version 1\nmention package.json:4\nloop-keyword#loops counted src/a.ts: 2 findings\nprojected hone.eslint.mjs\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 1; this version's check passes\n",
    });
  });

  it("lists each stale record the record commands pruned that is not debt", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: [
        "hone-records/authorised-locations/loop-keyword.json",
        "src/gone.ts",
        "package.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [locationRecords, srcGone, packageJson] = paths.value;

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [
            {
              placed: {
                place: { file: locationRecords, index: 0 },
                record: {
                  kind: "authorised-location",
                  symptom: LOOP_KEYWORD_LOOPS.symptom,
                  reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
                  file: srcGone,
                  holding: {
                    held: "carried",
                    entry: {},
                    lacks: [],
                    standing: { judgement: "established" },
                    binding: {},
                  },
                },
              },
              reason: "file-gone",
            },
          ],
          recountedDebt: [],
          projected: [],
        },
        mentions: [{ file: packageJson, line: 4 }],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded from version 1\nmention package.json:4\nloop-keyword#loops authorised-location src/gone.ts carried removed: stale, its file is no longer in the repository\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; this version's check passes\n",
    });
  });

  it("names the outside party a carried authorised location binds", () => {
    const roots = everyOk({
      entries: [REPO, "/repo/disciplines.json"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repo, disciplinesJson] = roots.value;
    const paths = everyOk({
      entries: ["hone.config.json", "src/adapters/ids.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeConfig, idsAdapter] = paths.value;

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo,
      path: PATH,
      carried: {
        written: [honeConfig],
        replaced: [],
        removed: { files: [disciplinesJson], folders: [] },
        records: [
          {
            recordKind: "authorised-location",
            clause: LOOPS_CLAUSE,
            file: idsAdapter,
            newKind: "authorised-location",
            check: LOOP_KEYWORD_LOOPS,
            holding: "carried",
            outsideParty: "uuid",
          },
        ],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded from version 1\nwrote hone.config.json\nremoved disciplines.json\nauthorised-location CD-15#loops src/adapters/ids.ts -> authorised-location loop-keyword#loops for uuid\ncarried loop-keyword#loops src/adapters/ids.ts\nupgrade: records written 1, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; this version's check passes\n",
    });
  });

  it("says when each rule set's version 1 names it wrote can be deleted", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: ["acme/rules/version-one-names.json", "hone.config.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [versionOneNames, honeConfig] = paths.value;

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [versionOneNames, honeConfig],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded from version 1\nwrote acme/rules/version-one-names.json\nwrote hone.config.json\nkeep acme/rules/version-one-names.json until the upgrade is on your main branch, then you can delete it: until then the check judges carried records by it\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; this version's check passes\n",
    });
  });

  it("names no rewrite when the repository had no team config", () => {
    const roots = everyOk({
      entries: [REPO, "/repo/disciplines.json"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repo, disciplinesJson] = roots.value;
    const honeConfig = createRepoPath("hone.config.json");
    assert(honeConfig.outcome === "ok");

    const upgradeSuccessOutcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo,
      path: PATH,
      carried: {
        written: [honeConfig.value],
        replaced: [],
        removed: { files: [disciplinesJson], folders: [] },
        records: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(upgradeSuccessOutcome).toEqual({
      code: 0,
      text: "upgraded from version 1\nwrote hone.config.json\nremoved disciplines.json\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; this version's check passes\n",
    });
  });

  it("says once that a clause-wide carve-out's findings are now debt by file, with its owner and its reason on the one line", () => {
    const roots = everyOk({
      entries: [REPO, "/repo/disciplines.json"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repo, disciplinesJson] = roots.value;
    const honeConfig = createRepoPath("hone.config.json");
    assert(honeConfig.outcome === "ok");

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo,
      path: PATH,
      carried: {
        written: [honeConfig.value],
        replaced: [],
        removed: { files: [disciplinesJson], folders: [] },
        records: [
          {
            recordKind: "clause-wide-carve-out",
            clause: LOOPS_CLAUSE,
            newKind: "debt-by-file",
            reason: "the tests are\ngenerated  by a tool",
            owner: "the\ntest team",
          },
        ],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded from version 1\nwrote hone.config.json\nremoved disciplines.json\nclause-wide-carve-out CD-15#loops -> debt for each file with a finding; owner: the test team; reason: the tests are generated by a tool\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; this version's check passes\n",
    });
  });

  it("names a file carve-out that answers nothing as not carried, counting no record written for it", () => {
    const roots = everyOk({
      entries: [REPO, "/repo/disciplines.json"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repo, disciplinesJson] = roots.value;
    const paths = everyOk({
      entries: ["hone.config.json", "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeConfig, srcA] = paths.value;

    const upgradeSuccessOutcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo,
      path: PATH,
      carried: {
        written: [honeConfig],
        replaced: [],
        removed: { files: [disciplinesJson], folders: [] },
        records: [
          {
            recordKind: "file-carve-out",
            clause: LOOPS_CLAUSE,
            file: srcA,
            newKind: "not-carried",
          },
        ],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(upgradeSuccessOutcome).toEqual({
      code: 0,
      text: "upgraded from version 1\nwrote hone.config.json\nremoved disciplines.json\nfile-carve-out CD-15#loops src/a.ts -> nothing it answers; not carried\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; this version's check passes\n",
    });
  });
});

describe("mapVersionTwoUpgradeToOutcome", () => {
  it("says there is nothing to upgrade when the layers were unchanged and nothing moved", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");

    const outcome = mapVersionTwoUpgradeToOutcome({
      layers: "unchanged",
      moved: [],
      repoRoot: repo.value,
      path: PATH,
    });

    expect(outcome).toEqual({
      code: 0,
      text: "nothing to upgrade: the settings and rule sets already hold this version's format\n",
    });
  });

  it("says only the layers were rewritten when no item moved", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");

    const outcome = mapVersionTwoUpgradeToOutcome({
      layers: "rewritten",
      moved: [],
      repoRoot: repo.value,
      path: PATH,
    });

    expect(outcome).toEqual({
      code: 0,
      text: "rewrote layers in hone.config.json from the earlier object form, with no change in meaning; commit what it wrote\n",
    });
  });

  it("lists each moved file relative to the repository and counts two files to an item", () => {
    const roots = everyOk({
      entries: [
        REPO,
        "/repo/rules/typescript/symptoms/a.md",
        "/repo/rules/typescript/symptoms/a.json",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repo, page, facts] = roots.value;

    const outcome = mapVersionTwoUpgradeToOutcome({
      layers: "unchanged",
      moved: [page, facts],
      repoRoot: repo,
      path: PATH,
    });

    expect(outcome).toEqual({
      code: 0,
      text: "wrote rules/typescript/symptoms/a.md\nwrote rules/typescript/symptoms/a.json\nitems whose facts moved out of their page into the .json file beside it: 1; commit what it wrote\n",
    });
  });

  it("prints the layers line before the moved files when both changed", () => {
    const roots = everyOk({
      entries: [
        REPO,
        "/repo/rules/typescript/symptoms/a.md",
        "/repo/rules/typescript/symptoms/a.json",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repo, page, facts] = roots.value;

    const outcome = mapVersionTwoUpgradeToOutcome({
      layers: "rewritten",
      moved: [page, facts],
      repoRoot: repo,
      path: PATH,
    });

    expect(outcome).toEqual({
      code: 0,
      text: "rewrote layers in hone.config.json from the earlier object form, with no change in meaning; commit what it wrote\nwrote rules/typescript/symptoms/a.md\nwrote rules/typescript/symptoms/a.json\nitems whose facts moved out of their page into the .json file beside it: 1; commit what it wrote\n",
    });
  });
});
