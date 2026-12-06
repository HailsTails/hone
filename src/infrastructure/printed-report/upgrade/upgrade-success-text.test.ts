import { assert, describe, expect, it } from "vitest";

import type { Check } from "../../../domain/language-layer/symptom-catalogue.ts";
import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../node/path-port.ts";
import { upgradeSuccessOutcomeOf } from "./upgrade-success-text.ts";

const REPO = absoluteRootOf("/repo");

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

const HONE_CONFIG_JSON = "hone.config.json";

const LOOP_KEYWORD_JSON = "hone-records/debt/loop-keyword.json";

const ESLINT_CONFIG_MJS = "eslint.config.mjs";

const A_ESLINT_CONFIG_MJS = "packages/a/eslint.config.mjs";

const A_TS = "src/a.ts";

const B_TS = "src/b.ts";

const CI_YML = ".github/workflows/ci.yml";

const PACKAGE_JSON = "package.json";

const LIB = "vendor/lib";

const AUTHORISED_LOCATIONS_LOOP_KEYWORD_JSON =
  "hone-records/authorised-locations/loop-keyword.json";

const C_TS = "src/c.ts";

const GONE_TS = "src/gone.ts";

const HONE_ESLINT_MJS = "hone.eslint.mjs";

const NOTHING_DONE = {
  removedCarried: [],
  recordedDebt: [],
  prunedDebt: [],
  prunedRecords: [],
  recountedDebt: [],
  projected: [],
};

const IDS_TS = "src/adapters/ids.ts";

const VERSION_ONE_NAMES_JSON = "acme/rules/version-one-names.json";

describe("upgradeSuccessOutcomeOf", () => {
  it("lists what was written, rewritten and removed, relative to the repository, then each record line, counting the records written", () => {
    const paths = everyOk({
      entries: [
        HONE_CONFIG_JSON,
        LOOP_KEYWORD_JSON,
        ESLINT_CONFIG_MJS,
        A_ESLINT_CONFIG_MJS,
        A_TS,
        B_TS,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeConfigJson, loopKeywordJson, eslintConfigMjs, aEslintConfigMjs, aTs, bTs] =
      paths.value;

    const outcome = upgradeSuccessOutcomeOf({
      repoRoot: REPO,
      path: PATH,
      carried: {
        written: [honeConfigJson, loopKeywordJson],
        replaced: [eslintConfigMjs, aEslintConfigMjs],
        removed: {
          files: [
            absoluteRootOf("/repo/discipline-exceptions/cd-15.json"),
            absoluteRootOf("/repo/disciplines.json"),
          ],
          folders: [absoluteRootOf("/repo/discipline-exceptions")],
        },
        records: [
          {
            recordKind: "file-carve-out",
            clause: LOOPS_CLAUSE,
            file: aTs,
            newKind: "debt",
            check: LOOP_KEYWORD_LOOPS,
            holding: "stated",
          },
          {
            recordKind: "authorised-location",
            clause: LOOPS_CLAUSE,
            file: bTs,
            newKind: "authorised-location",
            check: LOOP_KEYWORD_LOOPS,
            holding: "carried",
          },
        ],
        commandsDone: NOTHING_DONE,
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded to version 2\nwrote hone.config.json\nwrote hone-records/debt/loop-keyword.json\nrewrote eslint.config.mjs\nrewrote packages/a/eslint.config.mjs\nremoved discipline-exceptions/cd-15.json\nremoved disciplines.json\nremoved discipline-exceptions\nfile-carve-out CD-15#loops src/a.ts -> debt loop-keyword#loops\nauthorised-location CD-15#loops src/b.ts -> authorised-location loop-keyword#loops\ncarried loop-keyword#loops src/b.ts\nupgrade: records written 2, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; version 2's check passes\n",
    });
  });

  it("lists each mention of a version 1 file, then each file it could not read for mentions, after the record lines", () => {
    const paths = everyOk({
      entries: [HONE_CONFIG_JSON, A_TS, CI_YML, PACKAGE_JSON, LIB] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeConfigJson, aTs, ciYml, packageJson, lib] = paths.value;

    const outcome = upgradeSuccessOutcomeOf({
      repoRoot: REPO,
      path: PATH,
      carried: {
        written: [honeConfigJson],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [
          {
            recordKind: "file-carve-out",
            clause: LOOPS_CLAUSE,
            file: aTs,
            newKind: "debt",
            check: LOOP_KEYWORD_LOOPS,
            holding: "stated",
          },
        ],
        commandsDone: NOTHING_DONE,
        mentions: [
          { file: ciYml, line: 12 },
          { file: packageJson, line: 4 },
        ],
        unread: [{ file: lib, detail: "EISDIR: illegal operation on a directory" }],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded to version 2\nwrote hone.config.json\nfile-carve-out CD-15#loops src/a.ts -> debt loop-keyword#loops\nmention .github/workflows/ci.yml:12\nmention package.json:4\nmention-unread vendor/lib EISDIR: illegal operation on a directory\nupgrade: records written 1, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; version 2's check passes\n",
    });
  });

  it("lists each carried record the record commands removed, after the mentions, and counts it", () => {
    const paths = everyOk({
      entries: [AUTHORISED_LOCATIONS_LOOP_KEYWORD_JSON, B_TS, PACKAGE_JSON] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [loopKeywordJson, bTs, packageJson] = paths.value;

    const outcome = upgradeSuccessOutcomeOf({
      repoRoot: REPO,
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
                file: loopKeywordJson,
                index: 0,
              },
              record: {
                kind: "authorised-location",
                symptom: LOOP_KEYWORD_LOOPS.symptom,
                reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
                file: bTs,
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
      text: "upgraded to version 2\nmention package.json:4\nremoved loop-keyword#loops authorised-location src/b.ts carried: it answers nothing\nupgrade: records written 0, carried records removed 1, debt recorded 0, debt pruned 0, debt recounted 0; version 2's check passes\n",
    });
  });

  it("lists the debt the record commands recorded, after the mentions, and counts none that was already recorded", () => {
    const paths = everyOk({
      entries: [C_TS, A_TS, LOOP_KEYWORD_JSON, PACKAGE_JSON] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [cTs, aTs, loopKeywordJson, packageJson] = paths.value;

    const outcome = upgradeSuccessOutcomeOf({
      repoRoot: REPO,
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
              file: cTs,
              ruleSet: TOOL_RULE_SET,
              effect: "recorded",
              findings: 1,
            },
            {
              address: "loop-keyword#loops",
              file: aTs,
              ruleSet: TOOL_RULE_SET,
              effect: "already-recorded",
              heldIn: loopKeywordJson,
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
      text: "upgraded to version 2\nmention package.json:4\nloop-keyword#loops recorded src/c.ts\nupgrade: records written 0, carried records removed 0, debt recorded 1, debt pruned 0, debt recounted 0; version 2's check passes\n",
    });
  });

  it("lists the debt the record commands pruned and the counts they lowered, after the mentions, and counts each, then each file it projected", () => {
    const paths = everyOk({
      entries: [LOOP_KEYWORD_JSON, GONE_TS, A_TS, HONE_ESLINT_MJS, PACKAGE_JSON] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [loopKeywordJson, goneTs, aTs, honeEslintMjs, packageJson] = paths.value;

    const outcome = upgradeSuccessOutcomeOf({
      repoRoot: REPO,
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
              place: { file: loopKeywordJson, index: 1 },
              debt: {
                kind: "debt",
                symptom: LOOP_KEYWORD_LOOPS.symptom,
                reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
                file: goneTs,
                holding: { held: "stated" },
              },
              reason: "file-gone",
            },
          ],
          prunedRecords: [],
          recountedDebt: [
            {
              place: { file: loopKeywordJson, index: 0 },
              debt: {
                kind: "debt",
                symptom: LOOP_KEYWORD_LOOPS.symptom,
                reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
                file: aTs,
                findings: 3,
                holding: { held: "stated" },
              },
              findings: 2,
            },
          ],
          projected: [honeEslintMjs],
        },
        mentions: [{ file: packageJson, line: 4 }],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded to version 2\nmention package.json:4\nloop-keyword#loops removed src/gone.ts: stale, its file is no longer in the repository\nloop-keyword#loops counted src/a.ts: 2 findings\nprojected hone.eslint.mjs\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 1, debt recounted 1; version 2's check passes\n",
    });
  });

  it("lists each stale record the record commands pruned that is not debt", () => {
    const paths = everyOk({
      entries: [AUTHORISED_LOCATIONS_LOOP_KEYWORD_JSON, GONE_TS, PACKAGE_JSON] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [loopKeywordJson, goneTs, packageJson] = paths.value;

    const outcome = upgradeSuccessOutcomeOf({
      repoRoot: REPO,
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
                place: {
                  file: loopKeywordJson,
                  index: 0,
                },
                record: {
                  kind: "authorised-location",
                  symptom: LOOP_KEYWORD_LOOPS.symptom,
                  reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
                  file: goneTs,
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
      text: "upgraded to version 2\nmention package.json:4\nloop-keyword#loops authorised-location src/gone.ts carried removed: stale, its file is no longer in the repository\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; version 2's check passes\n",
    });
  });

  it("names the outside party a carried authorised location binds", () => {
    const paths = everyOk({
      entries: [HONE_CONFIG_JSON, IDS_TS] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeConfigJson, idsTs] = paths.value;

    const outcome = upgradeSuccessOutcomeOf({
      repoRoot: REPO,
      path: PATH,
      carried: {
        written: [honeConfigJson],
        replaced: [],
        removed: { files: [absoluteRootOf("/repo/disciplines.json")], folders: [] },
        records: [
          {
            recordKind: "authorised-location",
            clause: LOOPS_CLAUSE,
            file: idsTs,
            newKind: "authorised-location",
            check: LOOP_KEYWORD_LOOPS,
            holding: "carried",
            outsideParty: "uuid",
          },
        ],
        commandsDone: NOTHING_DONE,
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded to version 2\nwrote hone.config.json\nremoved disciplines.json\nauthorised-location CD-15#loops src/adapters/ids.ts -> authorised-location loop-keyword#loops for uuid\ncarried loop-keyword#loops src/adapters/ids.ts\nupgrade: records written 1, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; version 2's check passes\n",
    });
  });

  it("says when each rule set's version 1 names it wrote can be deleted", () => {
    const paths = everyOk({
      entries: [VERSION_ONE_NAMES_JSON, HONE_CONFIG_JSON] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [versionOneNamesJson, honeConfigJson] = paths.value;

    const outcome = upgradeSuccessOutcomeOf({
      repoRoot: REPO,
      path: PATH,
      carried: {
        written: [versionOneNamesJson, honeConfigJson],
        replaced: [],
        removed: { files: [], folders: [] },
        records: [],
        commandsDone: NOTHING_DONE,
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded to version 2\nwrote acme/rules/version-one-names.json\nwrote hone.config.json\nkeep acme/rules/version-one-names.json until your main branch is on version 2, then you can delete it: until then the check judges carried records by it\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; version 2's check passes\n",
    });
  });

  it("names no rewrite when the repository had no team config", () => {
    const honeConfigJson = createRepoPath("hone.config.json");
    assert(honeConfigJson.outcome === "ok");

    const upgradeSuccessOutcome = upgradeSuccessOutcomeOf({
      repoRoot: REPO,
      path: PATH,
      carried: {
        written: [honeConfigJson.value],
        replaced: [],
        removed: { files: [absoluteRootOf("/repo/disciplines.json")], folders: [] },
        records: [],
        commandsDone: NOTHING_DONE,
        mentions: [],
        unread: [],
      },
    });

    expect(upgradeSuccessOutcome).toEqual({
      code: 0,
      text: "upgraded to version 2\nwrote hone.config.json\nremoved disciplines.json\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; version 2's check passes\n",
    });
  });

  it("says once that a clause-wide carve-out's findings are now debt by file, with its owner and its reason on the one line", () => {
    const honeConfigJson = createRepoPath("hone.config.json");
    assert(honeConfigJson.outcome === "ok");

    const outcome = upgradeSuccessOutcomeOf({
      repoRoot: REPO,
      path: PATH,
      carried: {
        written: [honeConfigJson.value],
        replaced: [],
        removed: { files: [absoluteRootOf("/repo/disciplines.json")], folders: [] },
        records: [
          {
            recordKind: "clause-wide-carve-out",
            clause: LOOPS_CLAUSE,
            newKind: "debt-by-file",
            reason: "the tests are\ngenerated  by a tool",
            owner: "the\ntest team",
          },
        ],
        commandsDone: NOTHING_DONE,
        mentions: [],
        unread: [],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "upgraded to version 2\nwrote hone.config.json\nremoved disciplines.json\nclause-wide-carve-out CD-15#loops -> debt for each file with a finding; owner: the test team; reason: the tests are generated by a tool\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; version 2's check passes\n",
    });
  });

  it("names a file carve-out that answers nothing as not carried, counting no record written for it", () => {
    const paths = everyOk({ entries: [HONE_CONFIG_JSON, A_TS] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [honeConfigJson, aTs] = paths.value;

    const upgradeSuccessOutcome = upgradeSuccessOutcomeOf({
      repoRoot: REPO,
      path: PATH,
      carried: {
        written: [honeConfigJson],
        replaced: [],
        removed: { files: [absoluteRootOf("/repo/disciplines.json")], folders: [] },
        records: [
          {
            recordKind: "file-carve-out",
            clause: LOOPS_CLAUSE,
            file: aTs,
            newKind: "not-carried",
          },
        ],
        commandsDone: NOTHING_DONE,
        mentions: [],
        unread: [],
      },
    });

    expect(upgradeSuccessOutcome).toEqual({
      code: 0,
      text: "upgraded to version 2\nwrote hone.config.json\nremoved disciplines.json\nfile-carve-out CD-15#loops src/a.ts -> nothing it answers; not carried\nupgrade: records written 0, carried records removed 0, debt recorded 0, debt pruned 0, debt recounted 0; version 2's check passes\n",
    });
  });
});
