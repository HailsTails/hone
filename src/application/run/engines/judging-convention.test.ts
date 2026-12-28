import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { createTeamRuleSet } from "../../../domain/rule-set/rule-set-facts.ts";
import type { NamedEngineRun } from "../../ports/engine/engine-run.ts";
import { mapRunToJudgedRun } from "./judging-convention.ts";

const EMPTY_RUN: NamedEngineRun = {
  engine: "oxlint",
  coverableKinds: [],
  projection: "none",
  coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  hits: [],
  nativeExceptions: [],
  measured: [],
};

const FILE_NAME_HIT = {
  check: "name-off-its-casing#filename-case",
  anchor: { line: 1, column: 0 },
  snippet: "x",
} as const;

describe("mapRunToJudgedRun", () => {
  it("names the entry that judged a hit, and leaves a hit no entry judged as it was", () => {
    const paths = { web: "web", inWeb: "web/order-line.ts", inServer: "server/Order_Line.ts" };
    assert(areRepoPaths(paths));
    const judged = { ...FILE_NAME_HIT, file: paths.inWeb, ruleSet: "hone" } as const;
    const unjudged = { ...FILE_NAME_HIT, file: paths.inServer, ruleSet: "hone" } as const;

    const run = mapRunToJudgedRun({
      run: { ...EMPTY_RUN, hits: [judged, unjudged] },
      casing: [{ folders: [paths.web], files: ["PascalCase"] }],
    });

    expect(run).toEqual({
      ...EMPTY_RUN,
      hits: [
        { ...judged, judgedBy: { reach: "files", folder: "web", casings: ["PascalCase"] } },
        unjudged,
      ],
    });
  });

  it("names no entry on a team's own check, which reads no casing even under a built-in check's address", () => {
    const paths = { file: "web/order-line.ts" };
    assert(areRepoPaths(paths));
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const run = { ...EMPTY_RUN, hits: [{ ...FILE_NAME_HIT, file: paths.file, ruleSet: acme }] };

    const judged = mapRunToJudgedRun({
      run,
      casing: [{ folders: ["."], files: ["PascalCase"] }],
    });

    expect(judged).toEqual(run);
  });
});
