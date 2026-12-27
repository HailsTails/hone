import { assert, describe, expect, it } from "vitest";

import type { RecordCommandsDone } from "../../../application/ports/upgrade/proof-outcome.ts";
import type { Check } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { StatedDebt } from "../../../domain/records/hone-records/hone-record.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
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
  projected: [],
};

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

describe("mapCarriedToUpgradeOutcome", () => {
  it("lists what was written, rewritten and removed, relative to the repository", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFile = createAbsoluteRoot("/repo/discipline-exceptions/cd-15.json");
    assert(recordsFile.outcome === "ok");
    const disciplinesJson = createAbsoluteRoot("/repo/disciplines.json");
    assert(disciplinesJson.outcome === "ok");
    const exceptions = createAbsoluteRoot("/repo/discipline-exceptions");
    assert(exceptions.outcome === "ok");
    const honeConfig = createRepoPath("hone.config.json");
    assert(honeConfig.outcome === "ok");
    const debtRecords = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(debtRecords.outcome === "ok");
    const rootEslintConfig = createRepoPath("eslint.config.mjs");
    assert(rootEslintConfig.outcome === "ok");
    const packageEslintConfig = createRepoPath("packages/a/eslint.config.mjs");
    assert(packageEslintConfig.outcome === "ok");

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [honeConfig.value, debtRecords.value],
        replaced: [rootEslintConfig.value, packageEslintConfig.value],
        removed: {
          files: [recordsFile.value, disciplinesJson.value],
          folders: [exceptions.value],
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
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const srcB = createRepoPath("src/b.ts");
    assert(srcB.outcome === "ok");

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
            file: srcA.value,
            newKind: "debt",
            check: LOOP_KEYWORD_LOOPS,
            holding: "stated",
          },
          {
            recordKind: "authorised-location",
            clause: loops.value,
            file: srcB.value,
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
    const honeConfig = createRepoPath("hone.config.json");
    assert(honeConfig.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const ciWorkflow = createRepoPath(".github/workflows/ci.yml");
    assert(ciWorkflow.outcome === "ok");
    const packageJson = createRepoPath("package.json");
    assert(packageJson.outcome === "ok");
    const vendorLib = createRepoPath("vendor/lib");
    assert(vendorLib.outcome === "ok");

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [honeConfig.value],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [
          {
            recordKind: "file-carve-out",
            clause: loops.value,
            file: srcA.value,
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
          projected: [],
        },
        mentions: [
          { file: ciWorkflow.value, line: 12 },
          { file: packageJson.value, line: 4 },
        ],
        unread: [{ file: vendorLib.value, detail: "EISDIR: illegal operation on a directory" }],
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
    const locationRecords = createRepoPath("hone-records/authorised-locations/loop-keyword.json");
    assert(locationRecords.outcome === "ok");
    const srcB = createRepoPath("src/b.ts");
    assert(srcB.outcome === "ok");
    const packageJson = createRepoPath("package.json");
    assert(packageJson.outcome === "ok");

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
                file: locationRecords.value,
                index: 0,
              },
              record: {
                kind: "authorised-location",
                symptom: LOOP_KEYWORD_LOOPS.symptom,
                reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
                file: srcB.value,
                holding: {
                  held: "carried",
                  lacks: ["case"],
                  standing: { judgement: "unjudged", cause: "base-not-measured" },
                  binding: {},
                },
              },
            },
          ],
        },
        mentions: [{ file: packageJson.value, line: 4 }],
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
    const srcC = createRepoPath("src/c.ts");
    assert(srcC.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const debtRecords = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(debtRecords.outcome === "ok");
    const packageJson = createRepoPath("package.json");
    assert(packageJson.outcome === "ok");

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
              file: srcC.value,
              ruleSet: TOOL_RULE_SET,
              effect: "recorded",
              findings: 1,
            },
            {
              address: "loop-keyword#loops",
              file: srcA.value,
              ruleSet: TOOL_RULE_SET,
              effect: "already-recorded",
              heldIn: debtRecords.value,
            },
          ],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          prunedExcludes: [],
          projected: [],
        },
        mentions: [{ file: packageJson.value, line: 4 }],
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
    const debtRecords = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(debtRecords.outcome === "ok");
    const srcGone = createRepoPath("src/gone.ts");
    assert(srcGone.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const honeProjection = createRepoPath("hone.eslint.mjs");
    assert(honeProjection.outcome === "ok");
    const packageJson = createRepoPath("package.json");
    assert(packageJson.outcome === "ok");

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
              place: { file: debtRecords.value, index: 1 },
              debt: { ...loopsDebt, file: srcGone.value },
              reason: "file-gone",
            },
          ],
          recountedDebt: [
            {
              place: { file: debtRecords.value, index: 0 },
              debt: { ...loopsDebt, file: srcA.value, findings: 3 },
              findings: 2,
            },
          ],
          projected: [honeProjection.value],
        },
        mentions: [{ file: packageJson.value, line: 4 }],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]+\nmention package\.json:4\nloop-keyword#loops removed src\/gone\.ts: [^\n]+\nloop-keyword#loops recounted src\/a\.ts: from 3 to 2 findings\nprojected hone\.eslint\.mjs\nupgrade: [^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b0\b[^\d\n]*\b1\b[^\d\n]*\b1\b[^\n]*\n$/u,
      ),
    });
  });

  it("counts a lowered count as recounted, not as pruned", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const debtRecords = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(debtRecords.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const debt = {
      kind: "debt",
      symptom: LOOP_KEYWORD_LOOPS.symptom,
      reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
      holding: { held: "stated" },
      file: srcA.value,
    } satisfies StatedDebt;
    const recounted = { place: { file: debtRecords.value, index: 0 }, debt, findings: 1 };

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
    const locationRecords = createRepoPath("hone-records/authorised-locations/loop-keyword.json");
    assert(locationRecords.outcome === "ok");
    const srcGone = createRepoPath("src/gone.ts");
    assert(srcGone.outcome === "ok");
    const packageJson = createRepoPath("package.json");
    assert(packageJson.outcome === "ok");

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
                place: { file: locationRecords.value, index: 0 },
                record: {
                  kind: "authorised-location",
                  symptom: LOOP_KEYWORD_LOOPS.symptom,
                  reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
                  file: srcGone.value,
                  holding: {
                    held: "carried",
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
        mentions: [{ file: packageJson.value, line: 4 }],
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

  it("names the setting it dropped, then each exclude entry the record commands removed", () => {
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
        },
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]+\n[^\n]*\bfileExceptionWhyChains "optional"[^\n]*\n[^\n]*\bexclude generated\/old\b[^\n]*\nupgrade: [^\n]*\n$/u,
      ),
    });
  });

  it("names the outside party a carried authorised location binds", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const disciplinesJson = createAbsoluteRoot("/repo/disciplines.json");
    assert(disciplinesJson.outcome === "ok");
    const honeConfig = createRepoPath("hone.config.json");
    assert(honeConfig.outcome === "ok");
    const idsAdapter = createRepoPath("src/adapters/ids.ts");
    assert(idsAdapter.outcome === "ok");

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [honeConfig.value],
        replaced: [],
        removed: { files: [disciplinesJson.value], folders: [] },
        records: [
          {
            recordKind: "authorised-location",
            clause: loops.value,
            file: idsAdapter.value,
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
    const versionOneNames = createRepoPath("acme/rules/version-one-names.json");
    assert(versionOneNames.outcome === "ok");
    const honeConfig = createRepoPath("hone.config.json");
    assert(honeConfig.outcome === "ok");

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [versionOneNames.value, honeConfig.value],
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
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const disciplinesJson = createAbsoluteRoot("/repo/disciplines.json");
    assert(disciplinesJson.outcome === "ok");
    const honeConfig = createRepoPath("hone.config.json");
    assert(honeConfig.outcome === "ok");

    const upgradeSuccessOutcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [honeConfig.value],
        replaced: [],
        removed: { files: [disciplinesJson.value], folders: [] },
        records: [],
        drops: [],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [],
          prunedExcludes: [],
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
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const disciplinesJson = createAbsoluteRoot("/repo/disciplines.json");
    assert(disciplinesJson.outcome === "ok");
    const honeConfig = createRepoPath("hone.config.json");
    assert(honeConfig.outcome === "ok");

    const outcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [honeConfig.value],
        replaced: [],
        removed: { files: [disciplinesJson.value], folders: [] },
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
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const disciplinesJson = createAbsoluteRoot("/repo/disciplines.json");
    assert(disciplinesJson.outcome === "ok");
    const honeConfig = createRepoPath("hone.config.json");
    assert(honeConfig.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");

    const upgradeSuccessOutcome = mapCarriedToUpgradeOutcome({
      repoRoot: repo.value,
      path: PATH,
      carried: {
        written: [honeConfig.value],
        replaced: [],
        removed: { files: [disciplinesJson.value], folders: [] },
        records: [
          {
            recordKind: "file-carve-out",
            clause: loops.value,
            file: srcA.value,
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
      rewritten: [],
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
      rewritten: ["layers"],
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

  it("names every rewritten setting on the settings file's line", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");

    const outcome = mapVersionTwoUpgradeToOutcome({
      rewritten: ["layers", "testFiles"],
      moved: [],
      repoRoot: repo.value,
      path: PATH,
    });

    expect(outcome).toEqual({
      code: 0,
      text: expect.stringMatching(
        /^[^\n]*\blayers\b[^\n]*\btestFiles\b[^\n]*\bhone\.config\.json\b[^\n]*\n$/u,
      ),
    });
  });

  it("lists each moved file relative to the repository", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const page = createAbsoluteRoot("/repo/rules/typescript/symptoms/a.md");
    assert(page.outcome === "ok");
    const facts = createAbsoluteRoot("/repo/rules/typescript/symptoms/a.json");
    assert(facts.outcome === "ok");

    const outcome = mapVersionTwoUpgradeToOutcome({
      rewritten: [],
      moved: [page.value, facts.value],
      repoRoot: repo.value,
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
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const page = createAbsoluteRoot("/repo/rules/typescript/symptoms/a.md");
    assert(page.outcome === "ok");
    const facts = createAbsoluteRoot("/repo/rules/typescript/symptoms/a.json");
    assert(facts.outcome === "ok");

    const outcome = mapVersionTwoUpgradeToOutcome({
      rewritten: ["layers"],
      moved: [page.value, facts.value],
      repoRoot: repo.value,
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
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const page = createAbsoluteRoot("/repo/rules/typescript/symptoms/a.md");
    assert(page.outcome === "ok");
    const unmoved = { moved: [], repoRoot: repo.value, path: PATH };

    const nothing = mapVersionTwoUpgradeToOutcome({ ...unmoved, rewritten: [] });
    const layers = mapVersionTwoUpgradeToOutcome({ ...unmoved, rewritten: ["layers"] });
    const moved = mapVersionTwoUpgradeToOutcome({
      rewritten: [],
      moved: [page.value],
      repoRoot: repo.value,
      path: PATH,
    });

    expect(nothing.text).not.toBe(layers.text);
    expect(moved.text).not.toEqual(expect.stringContaining(nothing.text));
    expect(moved.text).not.toEqual(expect.stringContaining(layers.text));
  });
});
