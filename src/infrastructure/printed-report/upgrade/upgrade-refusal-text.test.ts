import { assert, describe, expect, it } from "vitest";

import type { RecordCommandsDone } from "../../../application/ports/upgrade/proof-outcome.ts";
import type { UpgradeFailure } from "../../../application/ports/upgrade/upgrade-stop.ts";
import { createCatalogueName } from "../../../domain/language-layer/catalogue-name.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../domain/repository/absolute-paths.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { createClauseId } from "../../../domain/rule-set/upgrade/create-clause-id.ts";
import { createDisciplineId } from "../../../domain/rule-set/upgrade/create-discipline-id.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { UNLINKED } from "../../command-line/installation/package-link.ts";
import { createPathPort } from "../../node/path-port.ts";
import {
  NOTHING_CHANGED,
  type UpgradeFailureOutcome,
  mapOracleRunRefusalToHeading,
  mapUpgradeFailureToOutcome,
  VERSION_ONE_PROJECT_MAY_HAVE_CHANGED,
} from "./upgrade-refusal-text.ts";

const SETTINGS = "/repo/hone.config.json";

const OLD_FILE = "/repo/disciplines.eslint.mjs";

const REPO_ROOT = "/repo";

const NO_COMMANDS_DONE: RecordCommandsDone = {
  removedCarried: [],
  recordedDebt: [],
  prunedDebt: [],
  prunedRecords: [],
  recountedDebt: [],
  prunedExcludes: [],
  projected: [],
};

const POSIX = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

type Row = {
  readonly name: string;
  readonly failure: UpgradeFailure;
  readonly outcome: UpgradeFailureOutcome;
};

describe("mapUpgradeFailureToOutcome", () => {
  it("reports the original refusal and the file that still needs restoration", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const oldFile = createAbsoluteRoot(OLD_FILE);
    assert(oldFile.outcome === "ok");
    const failure = {
      kind: "oracle-failed",
      failure: { kind: "check-without-projected-rule", check: "rebinding#parameter-reassignment" },
      removedByVersionOne: [],
      unrestored: [
        {
          written: "file-replaced",
          path: oldFile.value,
          detail: { kind: "undo-failed", detail: "EBUSY" },
        },
      ],
    } satisfies UpgradeFailure;

    const outcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(outcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\brebinding#parameter-reassignment\b[^\n]*\n[^\n]+\n[^\n]*\/repo\/disciplines\.eslint\.mjs\b[^\n]*\bEBUSY\b[^\n]*\n$/u,
      ),
    });
  });

  it("names once a file that another took the place of before it was put back", () => {
    const roots = { repoRoot: REPO_ROOT, oldFile: OLD_FILE };
    assert(areAbsolutePaths(roots));
    const { repoRoot, oldFile } = roots;
    const failure = {
      kind: "oracle-failed",
      failure: { kind: "check-without-projected-rule", check: "rebinding#parameter-reassignment" },
      removedByVersionOne: [],
      unrestored: [{ written: "file-removed", path: oldFile, detail: { kind: "path-exists" } }],
    } satisfies UpgradeFailure;

    const outcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot, path: POSIX, link: UNLINKED },
    });

    expect(outcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /\n[^\n]*\/repo\/disciplines\.eslint\.mjs (?![^\n]*(?:\/repo|\[object))[^\n]*\([^\n)]+\)\n$/u,
      ),
    });
  });

  it("reports a known failed restoration when the v1 project also fails", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const oldFile = createAbsoluteRoot(OLD_FILE);
    assert(oldFile.outcome === "ok");
    const failure = {
      kind: "version-one-project-failed",
      failure: { kind: "file-unreadable", path: "/repo/disciplines.json", detail: "EACCES" },
      removedByVersionOne: [],
      unrestored: [
        {
          written: "file-replaced",
          path: oldFile.value,
          detail: { kind: "undo-failed", detail: "EBUSY" },
        },
      ],
    } satisfies UpgradeFailure;

    const outcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(outcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]+\nload failure: file-unreadable disciplines\.json EACCES\n[^\n]+\n[^\n]+\n[^\n]*\/repo\/disciplines\.eslint\.mjs\b[^\n]*\bEBUSY\b[^\n]*\n$/u,
      ),
    });
  });

  it.each<Row>([
    {
      name: "version 1's check bindings cannot be read",
      failure: {
        kind: "oracle-failed",
        failure: {
          kind: "version-one-bindings-unread",
          failure: { kind: "unknown-check", address: "acme-checks#console-calls" },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]+\nload failure: [^\n]*\bunknown-check\b[^\n]*\bacme-checks#console-calls\b[^\n]*\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "an engine reports a check with no selected version 1 clause",
      failure: {
        kind: "oracle-failed",
        failure: {
          kind: "check-without-version-one-clause",
          mechanism: "eslint",
          check: "claimed-type#non-null-assertions",
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]*\beslint\b[^\n]*\bclaimed-type#non-null-assertions\b[^\n]*\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "the version 1 projection names no rule for a check",
      failure: {
        kind: "oracle-failed",
        failure: {
          kind: "check-without-projected-rule",
          check: "rebinding#parameter-reassignment",
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]*\brebinding#parameter-reassignment\b[^\n]*\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "version 2's projection cannot be made",
      failure: {
        kind: "plan-refused",
        refusal: {
          kind: "projection-failed",
          failure: {
            context: "settings",
            failure: { kind: "unknown-check", address: "names#names" },
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]+\nload failure: unknown-check names#names\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "this version's projection cannot write a file in the repository",
      failure: {
        kind: "plan-refused",
        refusal: {
          kind: "projection-failed",
          failure: {
            context: "files",
            failure: { kind: "file-unwritable", path: "/repo/hone.eslint.mjs", detail: "EACCES" },
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]+\nload failure: file-unwritable hone\.eslint\.mjs EACCES\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "this version's projection fails twice",
      failure: {
        kind: "plan-refused",
        refusal: {
          kind: "projection-failed",
          failure: {
            context: "engines",
            failure: {
              kind: "engine-failed",
              engine: "eslint",
              failures: [
                {
                  kind: "tool-failed",
                  detail: { kind: "unconverted", text: "the parser crashed" },
                },
                {
                  kind: "plugin-conflict",
                  detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
                },
              ],
            },
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]+\nload failure: engine-failed eslint tool-failed the parser crashed\nload failure: engine-failed eslint plugin-conflict two plugins named acme\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "the written records would reach beyond the entries",
      failure: {
        kind: "plan-refused",
        refusal: {
          kind: "reach-beyond-entries",
          records: [{ symptom: "loop-keyword#loops", file: "src/b.ts" }],
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]*\bloop-keyword#loops\b[^\n]*\bsrc\/b\.ts\b[^\n]*\n[^\n]*https:\/\/github\.com\/HailsTails\/hone\/issues\b[^\n]*\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "version 1's own project fails",
      failure: {
        kind: "version-one-project-failed",
        failure: { kind: "file-unreadable", path: "/repo/disciplines.json", detail: "EACCES" },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]+\nload failure: file-unreadable disciplines\.json EACCES\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "version 1's run fails",
      failure: {
        kind: "version-one-run-failed",
        failure: { kind: "run-failed", detail: "disciplines.json is malformed" },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]*\bdisciplines\.json is malformed\b[^\n]*\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "version 1's run stops on two load failures",
      failure: {
        kind: "version-one-run-failed",
        failure: {
          kind: "pass-failed",
          failure: {
            kind: "version-one-unloaded",
            failure: {
              kind: "runner-failed",
              mechanism: "eslint",
              failures: [
                {
                  kind: "tool-failed",
                  detail: { kind: "unconverted", text: "the parser crashed" },
                },
                {
                  kind: "plugin-conflict",
                  detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
                },
              ],
            },
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]+\nload failure: runner-failed eslint tool-failed the parser crashed\nload failure: runner-failed eslint plugin-conflict two plugins named acme\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "this version's run stops on two load failures",
      failure: {
        kind: "version-two-run-failed",
        failure: {
          kind: "run-load-failed",
          failure: {
            context: "engines",
            failure: {
              kind: "engine-failed",
              engine: "walker",
              failures: [
                {
                  kind: "tool-failed",
                  detail: { kind: "unconverted", text: "the parser crashed" },
                },
                {
                  kind: "plugin-conflict",
                  detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
                },
              ],
            },
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]+\nload failure: engine-failed walker tool-failed the parser crashed\nload failure: engine-failed walker plugin-conflict two plugins named acme\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "version 1's own run cannot load for the oracle",
      failure: {
        kind: "oracle-failed",
        failure: {
          kind: "version-one-unloaded",
          failure: {
            kind: "runner-failed",
            mechanism: "walker",
            failures: [
              { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
              {
                kind: "plugin-conflict",
                detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
              },
            ],
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]+\nload failure: runner-failed walker tool-failed the parser crashed\nload failure: runner-failed walker plugin-conflict two plugins named acme\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "version 1's selection cannot be moved onto this version's checks for two reasons",
      failure: {
        kind: "oracle-failed",
        failure: {
          kind: "version-one-settings-refused",
          refusals: [
            { kind: "clause-without-check", clause: "CD-13#layering" },
            { kind: "clause-without-check", clause: "CD-14#naming" },
          ],
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]+\nCD-13#layering [^\n]+\nCD-14#naming [^\n]+\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "two check names each come from more than one of version 1's selected clauses",
      failure: {
        kind: "oracle-failed",
        failure: {
          kind: "version-one-names-refused",
          refusals: [
            { kind: "check-on-several-clauses", check: "loop-keyword#loops", mechanism: "walker" },
            { kind: "check-on-several-clauses", check: "rebinding#loops", mechanism: "eslint" },
          ],
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]+\nloop-keyword#loops [^\n]+ walker\nrebinding#loops [^\n]+ eslint\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "version 1's proof run stops on the engine pass's own failure",
      failure: {
        kind: "version-one-run-failed",
        failure: {
          kind: "pass-failed",
          failure: {
            kind: "version-one-names-refused",
            refusals: [
              {
                kind: "check-on-several-clauses",
                check: "loop-keyword#loops",
                mechanism: "walker",
              },
              { kind: "check-on-several-clauses", check: "rebinding#loops", mechanism: "eslint" },
            ],
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]+\nloop-keyword#loops [^\n]+ walker\nrebinding#loops [^\n]+ eslint\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "the measured run before removing carried records leaves something unmeasured",
      failure: {
        kind: "record-command-failed",
        command: "remove-carried",
        failure: {
          kind: "run-unmeasured",
          unmeasured: [
            { kind: "engine-not-run", engine: { name: "eslint" }, projection: "measured-nothing" },
          ],
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]*\bremove-carried\b[^\n]*\n  engine-not-run eslint measured-nothing\b[^\n]+\n[^\n]+\n[^\n]+\n$/u,
        ),
      },
    },
    {
      name: "this version's check fails on the upgraded repository",
      failure: {
        kind: "check-failed",
        failing: [
          "unrecorded (1)",
          "claimed-type#cast-expressions eslint ignore hone.eslint.d.mts",
        ],
        unrestored: [],
        removedByVersionOne: [],
      },
      outcome: {
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]+\n  unrecorded \(1\)\n  claimed-type#cast-expressions eslint ignore hone\.eslint\.d\.mts\n[^\n]+\n[^\n]+\n$/u,
        ),
      },
    },
  ])("says what to do when $name", ({ failure, outcome }) => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual(outcome);
  });

  it("names the kind of a symptom no catalogue holds when version 1's own run cannot load for the oracle", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure: {
        kind: "oracle-failed",
        failure: {
          kind: "version-one-unloaded",
          failure: {
            kind: "symptom-unheld",
            symptom: { ruleSet: { name: acme.value }, name: "loop-keyword" },
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]+\nload failure: symptom-unheld acme\/loop-keyword: [^\n]+\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when version 1 already reports clauses uncovered", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const clauses = everyOk({
      entries: ["CD-1#claimed-type", "CD-2#claimed-members"] as const,
      resolve: createClauseAddress,
    });
    assert(clauses.outcome === "ok");

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure: {
        kind: "version-one-uncovered",
        clauses: clauses.value,
        unrestored: [],
        removedByVersionOne: [],
      },
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bCD-1#claimed-type, CD-2#claimed-members\b[^\n]*\bdisciplines\.json\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("names each clause of version 1 that maps to no check on its own line", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const claimedType = createClauseAddress("CD-1#claimed-type");
    assert(claimedType.outcome === "ok");
    const claimedMembers = createClauseAddress("CD-2#claimed-members");
    assert(claimedMembers.outcome === "ok");

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure: {
        kind: "oracle-failed",
        failure: {
          kind: "version-one-names-refused",
          refusals: [
            { kind: "clause-without-check", clause: claimedType.value },
            { kind: "clause-without-check", clause: claimedMembers.value },
          ],
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]+\nCD-1#claimed-type [^\n]+\nCD-2#claimed-members [^\n]+\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when a carve-out is held twice", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "oracle-failed",
      failure: {
        kind: "record-doubly-held",
        clause: "CD-14#class-syntax",
        file: srcA.value,
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bCD-14#class-syntax\b[^\n]*\bsrc\/a\.ts\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when a version 1 projection has no version 2 projection to take its place", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageProjection = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(packageProjection.outcome === "ok");
    const packageEslintConfig = createRepoPath("packages/a/eslint.config.mjs");
    assert(packageEslintConfig.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "projections-unpaired",
        refusal: {
          kind: "version-one-projection-unpaired",
          projection: packageProjection.value,
          config: packageEslintConfig.value,
          folder: "packages/a",
        },
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bpackages\/a\/disciplines\.eslint\.mjs\b[^\n]*\bpackages\/a\b(?!\/)[^\n]*\bpackages\/a\/eslint\.config\.mjs\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when version 2 would project a file no version 1 projection stands behind", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageHoneProjection = createRepoPath("packages/a/hone.eslint.mjs");
    assert(packageHoneProjection.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "projections-unpaired",
        refusal: {
          kind: "version-two-projection-unpaired",
          file: packageHoneProjection.value,
          folder: "packages/a",
        },
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bpackages\/a\/hone\.eslint\.mjs\b[^\n]*\bpackages\/a\b(?!\/)[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when version 2 would project a file at the repository root that version 1 has no projection for", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const honeProjection = createRepoPath("hone.eslint.mjs");
    assert(honeProjection.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "projections-unpaired",
        refusal: {
          kind: "version-two-projection-unpaired",
          file: honeProjection.value,
          folder: "",
        },
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n(?![^\n]* [,.][ \n])[^\n]*\bhone\.eslint\.mjs\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when a version 1 slice belongs to no config root and is out of date", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const oldProjection = createRepoPath("old/disciplines.eslint.mjs");
    assert(oldProjection.outcome === "ok");
    const olderProjection = createRepoPath("older/disciplines.eslint.mjs");
    assert(olderProjection.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "slice-left-in-place",
        files: [oldProjection.value, olderProjection.value],
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]* old\/disciplines\.eslint\.mjs\b[^\n]*\n[^\n]* older\/disciplines\.eslint\.mjs\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when a refusal comes after version 1's project removed a slice", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const rootProjection = createRepoPath("disciplines.eslint.mjs");
    assert(rootProjection.outcome === "ok");
    const oldProjection = createRepoPath("old/disciplines.eslint.mjs");
    assert(oldProjection.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "team-config-refused",
        refusal: {
          kind: "no-file-imports-projection",
          projection: rootProjection.value,
        },
      },
      unrestored: [],
      removedByVersionOne: [oldProjection.value],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bdisciplines\.eslint\.mjs\b[^\n]*\bimport projection from "\.\/disciplines\.eslint\.mjs"[^\n]*\n[^\n]+\n  \/repo\/old\/disciplines\.eslint\.mjs\n$/u,
      ),
    });
  });

  it("says what to do when the root projection is in no config", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const rootProjection = createRepoPath("disciplines.eslint.mjs");
    assert(rootProjection.outcome === "ok");
    const oldProjection = createRepoPath("old/disciplines.eslint.mjs");
    assert(oldProjection.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "oracle-failed",
      failure: {
        kind: "projection-not-current",
        file: rootProjection.value,
        state: "not-included",
      },
      unrestored: [],
      removedByVersionOne: [oldProjection.value],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n(?![^\n]* [,.][ \n])[^\n]*\bdisciplines\.eslint\.mjs\b[^\n]*\bnot-included\b[^\n]*\n[^\n]+\n  \/repo\/old\/disciplines\.eslint\.mjs\n$/u,
      ),
    });
  });

  it("says what to do when a version 1 slice is not applied by its config", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageProjection = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(packageProjection.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "oracle-failed",
      failure: {
        kind: "projection-not-current",
        file: packageProjection.value,
        state: "not-applied",
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bpackages\/a\/disciplines\.eslint\.mjs\b[^\n]*\bnot-applied\b[^\n]*\bpackages\/a\b(?!\/)[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when an authorised location was given no answer", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "location-unanswered",
        clause: "CD-27#test-body-logic",
        file: srcA.value,
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bCD-27#test-body-logic\b[^\n]*\bsrc\/a\.ts\b[^\n]*https:\/\/github\.com\/HailsTails\/hone\/issues\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when the team config's import is not static", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageEslintConfig = createRepoPath("packages/a/eslint.config.mjs");
    assert(packageEslintConfig.outcome === "ok");
    const packageProjection = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(packageProjection.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "config-import-refused",
        refusal: {
          kind: "no-projection-import",
          file: packageEslintConfig.value,
          projection: packageProjection.value,
        },
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bpackages\/a\/eslint\.config\.mjs\b[^\n]*\bpackages\/a\/disciplines\.eslint\.mjs\b[^\n]*\bimport projection from "\.\/disciplines\.eslint\.mjs"[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when a config names the version 1 projection outside its import", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const rootEslintConfig = createRepoPath("eslint.config.mjs");
    assert(rootEslintConfig.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "config-import-refused",
        refusal: { kind: "projection-named-elsewhere", file: rootEslintConfig.value },
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\beslint\.config\.mjs\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when no file imports the version 1 projection", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageProjection = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(packageProjection.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "team-config-refused",
        refusal: {
          kind: "no-file-imports-projection",
          projection: packageProjection.value,
        },
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bpackages\/a\/disciplines\.eslint\.mjs\b[^\n]*\bimport projection from "\.\/disciplines\.eslint\.mjs"[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when a slice version 1 removed cannot be placed in the repository", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const oldProjection = createRepoPath("old/disciplines.eslint.mjs");
    assert(oldProjection.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "unplaceable-path",
      file: oldProjection.value,
      unrestored: [],
      removedByVersionOne: [oldProjection.value],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bold\/disciplines\.eslint\.mjs\b[^\n]*https:\/\/github\.com\/HailsTails\/hone\/issues\b[^\n]*\n[^\n]+\n  \/repo\/old\/disciplines\.eslint\.mjs\n$/u,
      ),
    });
  });

  it("says what to do when the engine cannot map a version 1 projection's plugin imports", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const rootProjection = createRepoPath("disciplines.eslint.mjs");
    assert(rootProjection.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "version-one-imports-unmapped",
      file: rootProjection.value,
      failure: { kind: "file-unreadable", path: "/repo/disciplines.json", detail: "EACCES" },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bdisciplines\.eslint\.mjs\b[^\n]*\nload failure: file-unreadable disciplines\.json EACCES\n[^\n]+\n$/u,
      ),
    });
  });

  it("names the team config and both next steps when it still names a namespace the upgrade leaves out", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projection = createRepoPath("disciplines.eslint.mjs");
    assert(projection.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "dropped-namespace-named",
      projection: projection.value,
      namespace: "hone-cd2",
      file: config.value,
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bhone-cd2\b[^\n]*\bdisciplines\.eslint\.mjs\b[^\n]*\beslint\.config\.mjs\b[^\n]*\beslint\.config\.mjs\b[^\n]*\bhone-cd2\b[^\n]*\bhone\.config\.json\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when inline directives of both kinds, after version 1's own project removed a file", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const srcB = createRepoPath("src/b.ts");
    assert(srcB.outcome === "ok");
    const oldProjection = createRepoPath("old/disciplines.eslint.mjs");
    assert(oldProjection.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "directives-name-no-check",
      directives: [
        {
          kind: "names-no-check",
          ruleId: "hone/no-such-check",
          file: srcA.value,
          line: 3,
          text: "the text",
        },
        {
          kind: "version-1-id",
          ruleId: "hone/no-class-authoring",
          file: srcB.value,
          line: 7,
          text: "the text",
          replacedBy: ["hone/authored-class-or-this#class-keyword"],
        },
      ],
      unrestored: [],
      removedByVersionOne: [oldProjection.value],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]+\n  src\/b\.ts:7 hone\/no-class-authoring\b[^\n]*\bhone\/authored-class-or-this#class-keyword\n[^\n]+\n[^\n]+\n  src\/a\.ts:3 hone\/no-such-check\n[^\n]+\n[^\n]+\n  \/repo\/old\/disciplines\.eslint\.mjs\n$/u,
      ),
    });
  });

  it("says what to do when an inline directive naming a hone rule id that this version has no check under, with nothing changed", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "directives-name-no-check",
      directives: [
        {
          kind: "names-no-check",
          ruleId: "hone/no-such-check",
          file: srcA.value,
          line: 3,
          text: "the text",
        },
      ],
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]+\n  src\/a\.ts:3 hone\/no-such-check\n[^\n]+\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when an inline directive naming a version 1 rule id that version 2 runs as several checks, with nothing changed", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "directives-name-no-check",
      directives: [
        {
          kind: "version-1-id",
          ruleId: "hone/no-class-authoring",
          file: srcA.value,
          line: 3,
          text: "the text",
          replacedBy: ["hone/a#first", "hone/a#second"],
        },
      ],
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]+\n  src\/a\.ts:3 hone\/no-class-authoring\b[^\n]*\bhone\/a#first, hone\/a#second\n[^\n]+\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when one version 1 module serves clauses that become separate checks", () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const acme2 = createDisciplineId("ACME-2");
    assert(acme2.outcome === "ok");
    const draftFiles = createClauseId("draft-files");
    assert(draftFiles.outcome === "ok");
    const scratchFiles = createClauseId("scratch-files");
    assert(scratchFiles.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const pieceFolder = createRepoPath("acme/mechanisms/audit/ACME-2");
    assert(pieceFolder.outcome === "ok");
    const scratch = createRepoPath("scratch.ts");
    assert(scratch.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "piece-folder-unsplittable",
        folder: pieceFolder.value,
        split: {
          fault: "module-shared",
          module: scratch.value,
          clauses: [
            {
              ruleSet: { name: acmeRuleSet.value },
              discipline: acme2.value,
              clause: draftFiles.value,
            },
            {
              ruleSet: { name: acmeRuleSet.value },
              discipline: acme2.value,
              clause: scratchFiles.value,
            },
          ],
        },
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bacme\/mechanisms\/audit\/ACME-2\/scratch\.ts\b[^\n]*\bacme\/ACME-2#draft-files, acme\/ACME-2#scratch-files\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when a moved file names a module with an expression", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const pieceFolder = createRepoPath("acme/mechanisms/audit/ACME-2");
    assert(pieceFolder.outcome === "ok");
    const drafts = createRepoPath("acme/mechanisms/audit/ACME-2/drafts.ts");
    assert(drafts.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "piece-folder-unsplittable",
        folder: pieceFolder.value,
        split: {
          fault: "specifier-not-literal",
          file: drafts.value,
          line: 4,
        },
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bacme\/mechanisms\/audit\/ACME-2\/drafts\.ts:4\b[^\n]*\bacme\/mechanisms\/audit\/ACME-2\b(?!\/)[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when the imports of a piece folder cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const pieceFolder = createRepoPath("acme/mechanisms/audit/ACME-2");
    assert(pieceFolder.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "imports-unread",
        folder: pieceFolder.value,
        failure: {
          kind: "engine-invalid",
          engine: "walker",
          fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "no readSites" },
        },
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bacme\/mechanisms\/audit\/ACME-2\b[^\n]*\nload failure: runner-invalid walker [^\n]*\/install\/runner\.ts\b[^\n]*\bno readSites\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when a moved file imports something in its folder that the upgrade does not move", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const pieceFolder = createRepoPath("acme/mechanisms/audit/ACME-2");
    assert(pieceFolder.outcome === "ok");
    const drafts = createRepoPath("acme/mechanisms/audit/ACME-2/drafts.ts");
    assert(drafts.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "piece-folder-unsplittable",
        folder: pieceFolder.value,
        split: {
          fault: "target-not-moved",
          file: drafts.value,
          line: 2,
        },
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bacme\/mechanisms\/audit\/ACME-2\/drafts\.ts:2\b[^\n]*\bacme\/mechanisms\/audit\/ACME-2\b(?!\/)[^\n]*\bpiece\.json\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when a record command's run fails and a removed file cannot be put back", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const honeProjection = createRepoPath("hone.eslint.mjs");
    assert(honeProjection.outcome === "ok");
    const failure = {
      kind: "record-command-failed",
      command: "prune-debt",
      failure: {
        kind: "run-failed",
        failure: {
          context: "projection",
          failure: {
            kind: "projection-stale",
            problem: {
              scope: "projection",
              engine: { name: "eslint" },
              state: "out-of-date",
              file: honeProjection.value,
            },
            projectCommand: "hone project --repo /repo",
          },
        },
      },
      unrestored: [
        {
          written: "file-removed",
          path: settings.value,
          detail: { kind: "undo-failed", detail: "EPERM" },
        },
      ],
      removedByVersionOne: [],
    } satisfies UpgradeFailure;

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bprune-debt\b[^\n]*\nload failure: projection-stale eslint out-of-date\b[^\n]*\bhone\.eslint\.mjs\b[^\n]*\bhone project --repo \/repo\b[^\n]*\n[^\n]+\n[^\n]*\/repo\/hone\.config\.json\b[^\n]*\bEPERM\b[^\n]*\n$/u,
      ),
    });
  });

  it("says what to do when a records file a record command removes cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const failure = {
      kind: "write-refused",
      failure: { kind: "removed-file-unreadable", path: settings.value, detail: "EACCES" },
      unrestored: [],
      removedByVersionOne: [],
    } satisfies UpgradeFailure;

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\/repo\/hone\.config\.json\b[^\n]*\bEACCES\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when a file the upgrade wrote cannot be put back after version 1's project removed a slice", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const oldProjection = createRepoPath("old/disciplines.eslint.mjs");
    assert(oldProjection.outcome === "ok");
    const failure = {
      kind: "version-two-run-failed",
      failure: { kind: "run-failed", detail: "config unreadable" },
      unrestored: [
        {
          written: "file-created",
          path: settings.value,
          detail: { kind: "undo-failed", detail: "EBUSY" },
        },
      ],
      removedByVersionOne: [oldProjection.value],
    } satisfies UpgradeFailure;

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bconfig unreadable\b[^\n]*https:\/\/github\.com\/HailsTails\/hone\/issues\b[^\n]*\n[^\n]+\n  \/repo\/old\/disciplines\.eslint\.mjs\n[^\n]+\n[^\n]*\/repo\/hone\.config\.json\b[^\n]*\bEBUSY\b[^\n]*\n$/u,
      ),
    });
  });

  it("says what to do when a version 2 file already exists", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const failure = {
      kind: "write-refused",
      failure: { kind: "path-already-exists", path: settings.value },
      unrestored: [],
      removedByVersionOne: [],
    } satisfies UpgradeFailure;

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\/repo\/hone\.config\.json\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when a file cannot be removed", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const oldFile = createAbsoluteRoot(OLD_FILE);
    assert(oldFile.outcome === "ok");
    const failure = {
      kind: "write-refused",
      failure: { kind: "unremovable", path: oldFile.value, detail: "EBUSY" },
      unrestored: [],
      removedByVersionOne: [],
    } satisfies UpgradeFailure;

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\/repo\/disciplines\.eslint\.mjs\b[^\n]*\bEBUSY\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when the version 2 run fails and a file cannot be put back", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const oldFile = createAbsoluteRoot(OLD_FILE);
    assert(oldFile.outcome === "ok");
    const recordsFolder = createAbsoluteRoot("/repo/hone-records");
    assert(recordsFolder.outcome === "ok");
    const failure = {
      kind: "version-two-run-failed",
      failure: { kind: "run-failed", detail: "config unreadable" },
      unrestored: [
        {
          written: "file-created",
          path: settings.value,
          detail: { kind: "undo-failed", detail: "EBUSY" },
        },
        {
          written: "directory-created",
          path: recordsFolder.value,
          detail: { kind: "undo-failed", detail: "EACCES" },
        },
        {
          written: "file-replaced",
          path: oldFile.value,
          detail: { kind: "undo-failed", detail: "EPERM" },
        },
        {
          written: "file-removed",
          path: oldFile.value,
          detail: { kind: "undo-failed", detail: "EEXIST" },
        },
      ],
      removedByVersionOne: [],
    } satisfies UpgradeFailure;

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bconfig unreadable\b[^\n]*https:\/\/github\.com\/HailsTails\/hone\/issues\b[^\n]*\n[^\n]+\n[^\n]*\/repo\/hone\.config\.json\b[^\n]*\bEBUSY\b[^\n]*\n[^\n]*\/repo\/hone-records\b[^\n]*\bEACCES\b[^\n]*\n[^\n]*\/repo\/disciplines\.eslint\.mjs\b[^\n]*\bEPERM\b[^\n]*\n[^\n]*\/repo\/disciplines\.eslint\.mjs\b[^\n]*\bEEXIST\b[^\n]*\n$/u,
      ),
    });
  });

  it("says what to do when a version 1 file cannot be removed", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const oldFile = createAbsoluteRoot(OLD_FILE);
    assert(oldFile.outcome === "ok");
    const oldSettings = createAbsoluteRoot("/repo/disciplines.json");
    assert(oldSettings.outcome === "ok");
    const honeConfig = createRepoPath("hone.config.json");
    assert(honeConfig.outcome === "ok");
    const honeProjection = createRepoPath("hone.eslint.mjs");
    assert(honeProjection.outcome === "ok");
    const rootEslintConfig = createRepoPath("eslint.config.mjs");
    assert(rootEslintConfig.outcome === "ok");
    const packageEslintConfig = createRepoPath("packages/a/eslint.config.mjs");
    assert(packageEslintConfig.outcome === "ok");
    const failure = {
      kind: "removal-failed",
      failure: {
        kind: "unremovable",
        path: oldFile.value,
        detail: "EBUSY",
        removed: { files: [], folders: [] },
      },
      written: [honeConfig.value, honeProjection.value],
      replaced: [rootEslintConfig.value, packageEslintConfig.value],
      records: [],
      drops: [],
      commandsDone: NO_COMMANDS_DONE,
      remaining: [oldFile.value, oldSettings.value],
    } satisfies UpgradeFailure;

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 3,
      text: expect.stringMatching(
        /^upgrade incomplete:\n[^\n]*\bhone\.config\.json, hone\.eslint\.mjs\b[^\n]*\beslint\.config\.mjs, packages\/a\/eslint\.config\.mjs\b[^\n]*\/repo\/disciplines\.eslint\.mjs\b[^\n]*\bEBUSY\b[^\n]*\n[^\n]+\n  \/repo\/disciplines\.eslint\.mjs\n  \/repo\/disciplines\.json\nupgrade: [^\n]*\n$/u,
      ),
    });
  });

  it("names the setting it dropped and the exclude entries it removed when it cannot delete the version 1 files", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const oldFile = createAbsoluteRoot(OLD_FILE);
    assert(oldFile.outcome === "ok");
    const paths = { honeConfig: "hone.config.json", removedExclude: "generated/old" };
    assert(areRepoPaths(paths));
    const { honeConfig, removedExclude } = paths;
    const failure: UpgradeFailure = {
      kind: "removal-failed",
      failure: {
        kind: "unremovable",
        path: oldFile.value,
        detail: "EBUSY",
        removed: { files: [], folders: [] },
      },
      written: [honeConfig],
      replaced: [],
      records: [],
      drops: [{ kind: "file-exception-why-chains", value: "optional" }],
      commandsDone: { ...NO_COMMANDS_DONE, prunedExcludes: [removedExclude] },
      remaining: [oldFile.value],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 3,
      text: expect.stringMatching(
        /^upgrade incomplete:\n[^\n]+\n[^\n]+\n  \/repo\/disciplines\.eslint\.mjs\n[^\n]*\bfileExceptionWhyChains "optional"[^\n]*\n[^\n]*\bexclude generated\/old\b[^\n]*\nupgrade: [^\n]*\n$/u,
      ),
    });
  });

  it("says what to do when the rule set written from two names files cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const directConsole = createAbsoluteRoot(
      "/repo/acme/rules/typescript/symptoms/direct-console.md",
    );
    assert(directConsole.outcome === "ok");
    const acmeNames = createRepoPath("acme/version-two-names.json");
    assert(acmeNames.outcome === "ok");
    const webNames = createRepoPath("web/version-two-names.json");
    assert(webNames.outcome === "ok");
    const failure = {
      kind: "team-layout-unreadable",
      namesFiles: [acmeNames.value, webNames.value],
      failure: {
        kind: "rule-set-invalid",
        path: "/repo/acme/rules/typescript/symptoms/direct-console.md",
        fault: { kind: "path-not-in-repository", file: "/elsewhere/direct-console.md" },
      },
      unrestored: [
        {
          written: "file-created",
          path: directConsole.value,
          detail: { kind: "undo-failed", detail: "EBUSY" },
        },
      ],
      removedByVersionOne: [],
    } satisfies UpgradeFailure;

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bacme\/version-two-names\.json\b[^\n]*\bweb\/version-two-names\.json\b[^\n]*\nload failure: rule-set-invalid acme\/rules\/typescript\/symptoms\/direct-console\.md [^\n]*\/elsewhere\/direct-console\.md[^\n]*\n[^\n]+\n[^\n]*\/repo\/acme\/rules\/typescript\/symptoms\/direct-console\.md\b[^\n]*\bEBUSY\b[^\n]*\n$/u,
      ),
    });
  });

  it("points at the load failure when a team's rule set cannot be read and the upgrade wrote none", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure: {
        kind: "team-layout-unreadable",
        namesFiles: [],
        failure: { kind: "rule-set-not-upgraded", path: "/repo/web" },
        unrestored: [],
        removedByVersionOne: [],
      },
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n(?![^\n]*version-two-names)[^\n]+\nload failure: rule-set-not-upgraded web\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("says what to do when team clauses and definitions have not been written", () => {
    const consoleCalls = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleCalls.outcome === "ok");
    const loopCalls = createClauseAddress("acme/ACME-1#loop-calls");
    assert(loopCalls.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const loopKeyword = createCatalogueName("loop-keyword");
    assert(loopKeyword.outcome === "ok");
    const loops = createCatalogueName("loops");
    assert(loops.outcome === "ok");
    const namesFile = createRepoPath("acme/version-two-names.json");
    assert(namesFile.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "team-names-missing",
        missing: [
          {
            missing: "clause",
            clause: consoleCalls.value,
            namesFile: namesFile.value,
          },
          {
            missing: "own-check-name",
            clause: loopCalls.value,
            check: { symptom: loopKeyword.value, check: loops.value },
            namesFile: namesFile.value,
          },
          {
            missing: "definition",
            definition: { kind: "symptom", name: "direct-console" },
            namesFile: namesFile.value,
          },
          {
            missing: "definition",
            definition: { kind: "case", name: "changes-a-repository" },
            namesFile: namesFile.value,
          },
          {
            missing: "definition",
            definition: { kind: "principle", name: "repository-ready" },
            namesFile: namesFile.value,
          },
          {
            missing: "definition",
            definition: { kind: "rule", name: "no-console" },
            namesFile: namesFile.value,
          },
        ],
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]+\n  [^\n]*\bacme\/ACME-1#console-calls\b[^\n]*\bACME-1#console-calls\b[^\n]*"clauses"[^\n]*\bacme\/version-two-names\.json\b[^\n]*\n  [^\n]*\bacme\/ACME-1#loop-calls\b[^\n]*\bloop-keyword#loops\b[^\n]*"clauses"[^\n]*\bacme\/version-two-names\.json\b[^\n]*\n  [^\n]*\bsymptom direct-console\b[^\n]*"symptoms"[^\n]*\bacme\/version-two-names\.json\b[^\n]*\n  [^\n]*\bcase changes-a-repository\b[^\n]*"cases"[^\n]*\bacme\/version-two-names\.json\b[^\n]*\n  [^\n]*\bprinciple repository-ready\b[^\n]*"principles"[^\n]*\bacme\/version-two-names\.json\b[^\n]*\n  [^\n]*\brule no-console\b[^\n]*"rules"[^\n]*\bacme\/version-two-names\.json\b[^\n]*\n[^\n]*\bdocs\/extending\.md\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("counts the imports when a config imports the projection more than once", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "config-import-refused",
        refusal: { kind: "several-projection-imports", file: config.value, count: 3 },
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\beslint\.config\.mjs\b[^\n]*\b3\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("names the config candidate that cannot be read and why", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "team-config-refused",
        refusal: { kind: "config-candidate-unreadable", file: config.value, detail: "EACCES" },
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\beslint\.config\.mjs\b[^\n]*\bEACCES\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("names the clause and file of a carve-out given no answer", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: { kind: "carve-out-unanswered", clause: "CD-1#types", file: config.value },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bCD-1#types\b[^\n]*\beslint\.config\.mjs\b[^\n]*https:\/\/github\.com\/HailsTails\/hone\/issues\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("names the clause and file of a finding that no check is named for", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "oracle-failed",
      failure: {
        kind: "finding-not-attributable",
        clause: "CD-1#types",
        file: config.value,
        check: undefined,
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bCD-1#types\b[^\n]*\beslint\.config\.mjs\b[^\n]*https:\/\/github\.com\/HailsTails\/hone\/issues\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("names a rule set path the upgrade cannot place", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: { kind: "rule-set-path-unplaceable", path: "../outside" },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]* \.\.\/outside\b[^\n]*https:\/\/github\.com\/HailsTails\/hone\/issues\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("writes one line for each mapping refusal", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "mapping-refused",
        refusals: [
          { kind: "records-name-refused", name: "first-name" },
          { kind: "records-name-refused", name: "second-name" },
        ],
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bfirst-name\b[^\n]*\n[^\n]*\bsecond-name\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("names each record that would reach beyond the entries", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "plan-refused",
      refusal: {
        kind: "reach-beyond-entries",
        records: [
          { symptom: "first#one", file: "src/a.ts" },
          { symptom: "second#two", file: "src/b.ts" },
        ],
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\bfirst#one\b[^\n]*\bsrc\/a\.ts\b[^\n]*\bsecond#two\b[^\n]*\bsrc\/b\.ts\b[^\n]*\n[^\n]*https:\/\/github\.com\/HailsTails\/hone\/issues\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("names what stops version 1's files being read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "version-one-unreadable",
      failure: { kind: "unknown-clause", address: "CD-1#types" },
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]+\nload failure: unknown-clause CD-1#types\n[^\n]+\n$/u,
      ),
    });
  });

  it("lists each invalid version 1 record by its file, entry and problem", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "records-refused",
      refusal: {
        kind: "invalid-records",
        invalid: [
          {
            place: { layout: "split", file: config.value, index: 4 },
            problem: {
              kind: "evidence-refused",
              fields: [{ kind: "field-refused", path: ["reason"], refusal: { kind: "missing" } }],
            },
          },
          {
            place: { layout: "split", file: config.value, index: 7 },
            problem: {
              kind: "why-chain-refused",
              judged: "as-stated",
              faults: [{ kind: "answer-missing", position: 3 }, { kind: "root-evidence-missing" }],
            },
          },
          {
            place: { layout: "split", file: config.value, index: 9 },
            problem: {
              kind: "why-chain-refused",
              judged: "as-new-or-edited",
              faults: [{ kind: "owner-missing" }],
            },
          },
        ],
      },
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]+\n[^\n]*\beslint\.config\.mjs\b[^\n]*\b4\b[^\n]*\bevidence-refused\b[^\n]*\n[^\n]*\beslint\.config\.mjs\b[^\n]*\b7\b[^\n]*\bwhy-chain-refused\. whyChain\.whys\.3\.because\b[^\n]*; whyChain\.rootCheck\b[^\n]*\n[^\n]*\b9\b[^\n]*\bwhy-chain-refused\b[^\n]*\bdocs\/why-chain-contract\.md\b[^\n]*\bwhyChain\.owner\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("names the version 1 records file that is not JSON", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "records-refused",
      refusal: { kind: "entry-not-json", place: { layout: "split", file: config.value, index: 0 } },
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\beslint\.config\.mjs\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("names the records file outside its root when a removal is refused", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const outside = createAbsoluteRoot("/elsewhere/disciplines.json");
    assert(outside.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "removal-refused",
      failure: { kind: "records-file-outside-root", path: outside.value, root: repoRoot.value },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\/elsewhere\/disciplines\.json\b[^\n]*\/repo\b[^\n]*https:\/\/github\.com\/HailsTails\/hone\/issues\b[^\n]*\n[^\n]+\n$/u,
      ),
    });
  });

  it("leaves out the replaced files when none were replaced, and names the root a version 1 file is outside", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const outside = createAbsoluteRoot("/elsewhere/disciplines.json");
    assert(outside.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "removal-failed",
      failure: { kind: "records-file-outside-root", path: outside.value, root: repoRoot.value },
      written: [config.value],
      replaced: [],
      records: [],
      drops: [],
      commandsDone: NO_COMMANDS_DONE,
      remaining: [outside.value],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 3,
      text: expect.stringMatching(
        /^upgrade incomplete:\n[^;\n]*\beslint\.config\.mjs\b[^;\n]*\/elsewhere\/disciplines\.json\b[^;\n]*\/repo\b[^;\n]*\n[^\n]+\n  \/elsewhere\/disciplines\.json\nupgrade: [^\n]*\n$/u,
      ),
    });
  });

  it("words the carve-out and the authorised location given no answer apart", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const placement = { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED };
    const refused = { kind: "plan-refused", unrestored: [], removedByVersionOne: [] } as const;
    const entry = { clause: "CD-1#types", file: file.value };

    const carveOut = mapUpgradeFailureToOutcome({
      failure: { ...refused, refusal: { kind: "carve-out-unanswered", ...entry } },
      placement,
    });
    const location = mapUpgradeFailureToOutcome({
      failure: { ...refused, refusal: { kind: "location-unanswered", ...entry } },
      placement,
    });

    expect(carveOut.text).not.toBe(location.text);
  });

  it("words an expression specifier apart from a target that does not move", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const placement = { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED };
    const refused = { kind: "plan-refused", unrestored: [], removedByVersionOne: [] } as const;
    const split = { file: file.value, line: 2 };

    const expression = mapUpgradeFailureToOutcome({
      failure: {
        ...refused,
        refusal: {
          kind: "piece-folder-unsplittable",
          folder: file.value,
          split: { fault: "specifier-not-literal", ...split },
        },
      },
      placement,
    });
    const unmoved = mapUpgradeFailureToOutcome({
      failure: {
        ...refused,
        refusal: {
          kind: "piece-folder-unsplittable",
          folder: file.value,
          split: { fault: "target-not-moved", ...split },
        },
      },
      placement,
    });

    expect(expression.text).not.toBe(unmoved.text);
  });

  it("heads each way version 1's own run cannot be made apart from the others", () => {
    const check = "loop-keyword#loops";
    const settingsRefused = {
      kind: "version-one-settings-refused",
      refusals: [{ kind: "clause-without-check", clause: "CD-15#loops" }],
    } as const;
    const namesRefused = {
      kind: "version-one-names-refused",
      refusals: [{ kind: "check-on-several-clauses", check, mechanism: "eslint" }],
    } as const;
    const unloaded = {
      kind: "version-one-unloaded",
      failure: { kind: "unknown-rule-set", name: "acme" },
    } as const;
    const bindingsUnread = {
      kind: "version-one-bindings-unread",
      failure: { kind: "unknown-check", address: check },
    } as const;
    const clauseMissing = {
      kind: "check-without-version-one-clause",
      mechanism: "eslint",
      check,
    } as const;
    const ruleMissing = { kind: "check-without-projected-rule", check } as const;

    const headings = new Set([
      mapOracleRunRefusalToHeading(settingsRefused),
      mapOracleRunRefusalToHeading(namesRefused),
      mapOracleRunRefusalToHeading(unloaded),
      mapOracleRunRefusalToHeading(bindingsUnread),
      mapOracleRunRefusalToHeading(clauseMissing),
      mapOracleRunRefusalToHeading(ruleMissing),
    ]);

    expect(headings.size).toBe(6);
  });

  it("words each way a write is refused apart from the others", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const placement = { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED };
    const refused = { kind: "write-refused", unrestored: [], removedByVersionOne: [] } as const;
    const at = { path: settings.value, detail: "EBUSY" };

    const replacedUnreadable = mapUpgradeFailureToOutcome({
      failure: { ...refused, failure: { kind: "replaced-file-unreadable", ...at } },
      placement,
    });
    const removedUnreadable = mapUpgradeFailureToOutcome({
      failure: { ...refused, failure: { kind: "removed-file-unreadable", ...at } },
      placement,
    });
    const uncreatable = mapUpgradeFailureToOutcome({
      failure: { ...refused, failure: { kind: "directory-uncreatable", ...at } },
      placement,
    });
    const unwritable = mapUpgradeFailureToOutcome({
      failure: { ...refused, failure: { kind: "unwritable", ...at } },
      placement,
    });
    const unremovable = mapUpgradeFailureToOutcome({
      failure: { ...refused, failure: { kind: "unremovable", ...at } },
      placement,
    });
    const texts = new Set([
      replacedUnreadable.text,
      removedUnreadable.text,
      uncreatable.text,
      unwritable.text,
      unremovable.text,
    ]);

    expect(texts.size).toBe(5);
  });

  it("words the three repairs for a file that could not be put back apart from each other", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const placement = { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED };
    const refused = {
      kind: "version-one-run-failed",
      failure: { kind: "run-failed", detail: "disk full" },
      removedByVersionOne: [],
    } as const;
    const left = {
      path: settings.value,
      detail: { kind: "undo-failed", detail: "EBUSY" },
    } as const;

    const created = mapUpgradeFailureToOutcome({
      failure: { ...refused, unrestored: [{ written: "file-created", ...left }] },
      placement,
    });
    const createdFolder = mapUpgradeFailureToOutcome({
      failure: { ...refused, unrestored: [{ written: "directory-created", ...left }] },
      placement,
    });
    const replaced = mapUpgradeFailureToOutcome({
      failure: { ...refused, unrestored: [{ written: "file-replaced", ...left }] },
      placement,
    });
    const texts = new Set([created.text, createdFolder.text, replaced.text]);

    expect(texts.size).toBe(3);
  });

  it("words version 1's run failing for the oracle apart from it failing as a proof run", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const placement = { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED };
    const unchanged = { unrestored: [], removedByVersionOne: [] };

    const oracle = mapUpgradeFailureToOutcome({
      failure: {
        kind: "oracle-failed",
        failure: { kind: "check-without-projected-rule", check: "loop-keyword#loops" },
        ...unchanged,
      },
      placement,
    });
    const run = mapUpgradeFailureToOutcome({
      failure: {
        kind: "version-one-run-failed",
        failure: { kind: "run-failed", detail: "disk full" },
        ...unchanged,
      },
      placement,
    });

    expect(oracle.text).not.toBe(run.text);
  });

  it("closes a failed version 1 project by saying its files may have changed", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure: {
        kind: "version-one-project-failed",
        failure: { kind: "file-unreadable", path: "/repo/disciplines.json", detail: "EACCES" },
        unrestored: [],
        removedByVersionOne: [],
      },
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringContaining(VERSION_ONE_PROJECT_MAY_HAVE_CHANGED),
    });
  });

  it("says a repository was left as it was apart from saying its files may have changed", () => {
    expect(NOTHING_CHANGED).not.toBe(VERSION_ONE_PROJECT_MAY_HAVE_CHANGED);
  });

  it("closes a refusal that left the repository as it was by saying so", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure: {
        kind: "version-one-run-failed",
        failure: { kind: "run-failed", detail: "disk full" },
        unrestored: [],
        removedByVersionOne: [],
      },
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringContaining(NOTHING_CHANGED),
    });
  });

  it("lists each thing left unmeasured, with the command that writes a missing projection", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projection = createRepoPath("hone.eslint.mjs");
    assert(projection.outcome === "ok");
    const failure: UpgradeFailure = {
      kind: "record-command-failed",
      command: "record-debt",
      failure: {
        kind: "run-unmeasured",
        unmeasured: [
          { kind: "engine-not-run", engine: { name: "eslint" }, projection: "measured-nothing" },
          {
            kind: "engine-not-run",
            engine: { name: "eslint" },
            projection: "missing",
            file: projection.value,
          },
        ],
      },
      unrestored: [],
      removedByVersionOne: [],
    };

    const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
      failure,
      placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
    });

    expect(upgradeFailureOutcome).toEqual({
      code: 1,
      text: expect.stringMatching(
        /^upgrade refused:\n[^\n]*\brecord-debt\b[^\n]*\n {2}engine-not-run eslint measured-nothing\b[^\n]+\n {2}engine-not-run eslint missing\b[^\n]*\bhone\.eslint\.mjs\b[^\n]*\bhone project\b[^\n]+\n[^\n]+\n[^\n]+\n$/u,
      ),
    });
  });

  it.each(["replaced-file-unreadable", "directory-uncreatable", "unwritable"] as const)(
    "names the path and the detail of a write refused as %s",
    (kind) => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");
      const settings = createAbsoluteRoot(SETTINGS);
      assert(settings.outcome === "ok");
      const failure = {
        kind: "write-refused",
        failure: { kind, path: settings.value, detail: "EACCES" },
        unrestored: [],
        removedByVersionOne: [],
      } satisfies UpgradeFailure;

      const upgradeFailureOutcome = mapUpgradeFailureToOutcome({
        failure,
        placement: { repoRoot: repoRoot.value, path: POSIX, link: UNLINKED },
      });

      expect(upgradeFailureOutcome).toEqual({
        code: 1,
        text: expect.stringMatching(
          /^upgrade refused:\n[^\n]*\/repo\/hone\.config\.json\b[^\n]*\bEACCES\b[^\n]*\n[^\n]+\n$/u,
        ),
      });
    },
  );
});
