import { assert, describe, expect, it } from "vitest";

import type { RecordCommandsDone } from "../../../application/ports/upgrade/proof-outcome.ts";
import type { Check } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { StatedDebt } from "../../../domain/records/hone-records/hone-record.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import { createPathPort } from "../../node/path-port.ts";
import {
  mapCarriedToUpgradeOutcome,
  mapVersionTwoUpgradeToOutcome,
} from "./upgrade-success-text.ts";

const REPO = "/repo";

const LOOP_KEYWORD_LOOPS: Check = {
  name: "loops",
  symptom: { ruleSet: "hone", name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  engines: [{ name: "walker" }],
  forms: [],
  findingSpecifics: [],
};

const NO_COMMANDS_DONE: RecordCommandsDone = {
  removedCarried: [],
  recordedDebt: [],
  prunedDebt: [],
  prunedRecords: [],
  recountedDebt: [],
  prunedExcludes: [],
  prunedFixtures: [],
  projected: [],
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
        drops: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          prunedExcludes: [],
          prunedFixtures: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]+\nwrote hone\.config\.json\nwrote hone-records\/debt\/loop-keyword\.json\nrewrote eslint\.config\.mjs\nrewrote packages\/a\/eslint\.config\.mjs\nremoved discipline-exceptions\/cd-15\.json\nremoved disciplines\.json\nremoved discipline-exceptions\nupgrade: [^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\n]*\n$/u,
      ),
    });
  });

  it("lists each record line after the removed files, counting the records written", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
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
            clause: loops.value,
            file: srcA,
            newKind: "debt",
            check: LOOP_KEYWORD_LOOPS,
            holding: "stated",
          },
          {
            recordKind: "authorised-location",
            clause: loops.value,
            file: srcB,
            newKind: "authorised-location",
            check: LOOP_KEYWORD_LOOPS,
            holding: "carried",
          },
        ],
        drops: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          prunedExcludes: [],
          prunedFixtures: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]+\nfile-carve-out CD-15#loops src\/a\.ts -> debt loop-keyword#loops\nauthorised-location CD-15#loops src\/b\.ts -> authorised-location loop-keyword#loops\ncarried loop-keyword#loops src\/b\.ts\nupgrade: [^\d\n]*\b2\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\n]*\n$/u,
      ),
    });
  });

  it("lists each mention of a version 1 file, then each file it could not read for mentions, after the record lines", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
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
            clause: loops.value,
            file: srcA,
            newKind: "debt",
            check: LOOP_KEYWORD_LOOPS,
            holding: "stated",
          },
        ],
        drops: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          prunedExcludes: [],
          prunedFixtures: [],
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
      text: expect.stringMatching(
        /^[^\n]+\nwrote hone\.config\.json\nfile-carve-out CD-15#loops src\/a\.ts -> debt loop-keyword#loops\nmention \.github\/workflows\/ci\.yml:12\nmention package\.json:4\nmention-unread vendor\/lib EISDIR: illegal operation on a directory\nupgrade: [^\d\n]*\b1\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\n]*\n$/u,
      ),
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
        drops: [],
        commandsDone: {
          ...NO_COMMANDS_DONE,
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
        },
        mentions: [{ file: packageJson, line: 4 }],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]+\nmention package\.json:4\nremoved loop-keyword#loops authorised-location src\/b\.ts carried: [^\n]+\nupgrade: [^\d\n]*\b0\b[^\d\n]*\b1\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\n]*\n$/u,
      ),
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
        drops: [],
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
          prunedExcludes: [],
          prunedFixtures: [],
          projected: [],
        },
        mentions: [{ file: packageJson, line: 4 }],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]+\nmention package\.json:4\nloop-keyword#loops recorded src\/c\.ts\nupgrade: [^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b1\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\n]*\n$/u,
      ),
    });
  });

  it("lists the debt the record commands pruned and the counts they lowered, after the mentions, and counts each, then each file it projected", () => {
    const loopsDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD_LOOPS.symptom,
      reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
      holding: { held: "stated" },
    } satisfies Omit<StatedDebt, "file">;
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: [
        "hone-records/debt/loop-keyword.json",
        "src/gone.ts",
        "src/a.ts",
        "hone.eslint.mjs",
        "package.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [debtRecords, srcGone, srcA, honeProjection, packageJson] = paths.value;

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [],
        drops: [],
        commandsDone: {
          ...NO_COMMANDS_DONE,
          prunedDebt: [
            {
              place: { file: debtRecords, index: 1 },
              debt: { ...loopsDebt, file: srcGone },
              reason: "file-gone",
            },
          ],
          recountedDebt: [
            {
              place: { file: debtRecords, index: 0 },
              debt: { ...loopsDebt, file: srcA, findings: 3 },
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
      text: expect.stringMatching(
        /^[^\n]+\nmention package\.json:4\nloop-keyword#loops removed src\/gone\.ts: [^\n]+\nloop-keyword#loops counted src\/a\.ts: 2 findings\nprojected hone\.eslint\.mjs\nupgrade: [^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b1\b[^\d\n]*\b1\b[^\n]*\n$/u,
      ),
    });
  });

  it("counts a lowered count as recounted, not as pruned", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: ["hone-records/debt/loop-keyword.json", "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [debtRecords, srcA] = paths.value;
    const debt = {
      kind: "debt",
      symptom: LOOP_KEYWORD_LOOPS.symptom,
      reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
      holding: { held: "stated" },
      file: srcA,
    } satisfies StatedDebt;
    const recounted = { place: { file: debtRecords, index: 0 }, debt, findings: 1 };

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [],
        drops: [],
        commandsDone: { ...NO_COMMANDS_DONE, recountedDebt: [recounted] },
        mentions: [],
        unread: [],
      },
    });

    expect(outcome.text).toEqual(
      expect.stringMatching(
        /\nupgrade: [^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b1\b[^\n]*\n$/u,
      ),
    );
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
        drops: [],
        commandsDone: {
          ...NO_COMMANDS_DONE,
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
        },
        mentions: [{ file: packageJson, line: 4 }],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]+\nmention package\.json:4\nloop-keyword#loops authorised-location src\/gone\.ts carried removed: [^\n]+\nupgrade: [^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\n]*\n$/u,
      ),
    });
  });

  it("names the setting it dropped, then each exclude entry and fixture folder the record commands removed", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const removedExclude = createRepoPath("generated/old");
    assert(removedExclude.outcome === "ok");

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [],
        drops: [{ kind: "file-exception-why-chains", value: "optional" }],
        commandsDone: {
          ...NO_COMMANDS_DONE,
          prunedExcludes: [removedExclude.value],
          prunedFixtures: ["samples"],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]+\n[^\n]*\bfileExceptionWhyChains "optional"[^\n]*\n[^\n]*\bexclude generated\/old\b[^\n]*\n[^\n]*\bfixtures samples\b[^\n]*\nupgrade: [^\n]*\n$/u,
      ),
    });
  });

  it("names the outside party a carried authorised location binds", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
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
            clause: loops.value,
            file: idsAdapter,
            newKind: "authorised-location",
            check: LOOP_KEYWORD_LOOPS,
            holding: "carried",
            outsideParty: "uuid",
          },
        ],
        drops: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          prunedExcludes: [],
          prunedFixtures: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]+\nwrote hone\.config\.json\nremoved disciplines\.json\nauthorised-location CD-15#loops src\/adapters\/ids\.ts -> authorised-location loop-keyword#loops[^\n]*\buuid\ncarried loop-keyword#loops src\/adapters\/ids\.ts\nupgrade: [^\d\n]*\b1\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\n]*\n$/u,
      ),
    });
  });

  it("names each rule set's version 1 names file it wrote on a line of its own", () => {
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
        drops: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          prunedExcludes: [],
          prunedFixtures: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]+\nwrote acme\/rules\/version-one-names\.json\nwrote hone\.config\.json\n[^\n]*\bacme\/rules\/version-one-names\.json\b[^\n]*\nupgrade: [^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\n]*\n$/u,
      ),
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
        drops: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          prunedExcludes: [],
          prunedFixtures: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(upgradeSuccessOutcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]+\nwrote hone\.config\.json\nremoved disciplines\.json\nupgrade: [^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\n]*\n$/u,
      ),
    });
  });

  it("prints a clause-wide carve-out on one line, with its owner and its reason", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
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
            clause: loops.value,
            newKind: "debt-by-file",
            reason: "the tests are\ngenerated  by a tool",
            owner: "the\ntest team",
          },
        ],
        drops: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          prunedExcludes: [],
          prunedFixtures: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]+\nwrote hone\.config\.json\nremoved disciplines\.json\nclause-wide-carve-out CD-15#loops -> [^\n]*\bthe test team\b[^\n]*\bthe tests are generated by a tool\nupgrade: [^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\n]*\n$/u,
      ),
    });
  });

  it("names a file carve-out that answers nothing as not carried, counting no record written for it", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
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
            clause: loops.value,
            file: srcA,
            newKind: "not-carried",
          },
        ],
        drops: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          prunedExcludes: [],
          prunedFixtures: [],
          projected: [],
        },
        mentions: [],
        unread: [],
      },
    });

    expect(upgradeSuccessOutcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]+\nwrote hone\.config\.json\nremoved disciplines\.json\nfile-carve-out CD-15#loops src\/a\.ts -> (?!debt |authorised-location )[^\n]+\nupgrade: [^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\n]*\n$/u,
      ),
    });
  });
});

describe("mapVersionTwoUpgradeToOutcome", () => {
  it("prints one line that does not name the settings file when the layers were unchanged and nothing moved", () => {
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
      text: expect.stringMatching(/^[^\n]+\n$/u),
    });
    expect(outcome.text).not.toContain(SETTINGS_FILE_NAME);
  });

  it("prints one line naming the settings file when the layers were rewritten and no item moved", () => {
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
      text: expect.stringMatching(/^[^\n]+\n$/u),
    });
    expect(outcome.text).toContain(SETTINGS_FILE_NAME);
  });

  it("lists each moved file relative to the repository", () => {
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
      text: expect.stringMatching(
        /^wrote rules\/typescript\/symptoms\/a\.md\nwrote rules\/typescript\/symptoms\/a\.json\n(?![^\n]*hone\.config\.json)[^\n]+\n$/u,
      ),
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
      text: expect.stringMatching(
        /^[^\n]*\bhone\.config\.json\b[^\n]*\nwrote rules\/typescript\/symptoms\/a\.md\nwrote rules\/typescript\/symptoms\/a\.json\n(?![^\n]*hone\.config\.json)[^\n]+\n$/u,
      ),
    });
  });

  it("says something different for nothing to upgrade, rewritten layers and moved items", () => {
    const roots = everyOk({
      entries: [REPO, "/repo/rules/typescript/symptoms/a.md"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repo, page] = roots.value;
    const unmoved = { moved: [], repoRoot: repo, path: PATH };

    const nothing = mapVersionTwoUpgradeToOutcome({ ...unmoved, layers: "unchanged" });
    const layers = mapVersionTwoUpgradeToOutcome({ ...unmoved, layers: "rewritten" });
    const moved = mapVersionTwoUpgradeToOutcome({
      layers: "unchanged",
      moved: [page],
      repoRoot: repo,
      path: PATH,
    });

    expect(nothing.text).not.toBe(layers.text);
    expect(moved.text).not.toEqual(expect.stringContaining(nothing.text));
    expect(moved.text).not.toEqual(expect.stringContaining(layers.text));
  });
});
