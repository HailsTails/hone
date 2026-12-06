import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { mapRequestToJudgedRequest } from "./judged-request.ts";

describe("mapRequestToJudgedRequest", () => {
  it("leaves the listed outputs out of the files judged and the tracked paths", () => {
    const paths = everyOk({
      entries: ["src/source.ts", "hone.eslint.d.mts", "hone.eslint.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [sourceTs, honeEslintDMts, honeEslintMjs] = paths.value;

    const judged = mapRequestToJudgedRequest({
      engineRequest: {
        files: [sourceTs, honeEslintDMts],
        trackedPaths: [sourceTs, honeEslintMjs, honeEslintDMts],
      },
      outputs: [honeEslintMjs, honeEslintDMts],
    });

    expect(judged).toEqual({
      files: [sourceTs],
      trackedPaths: [sourceTs],
    });
  });

  it("keeps an authored file named as an output elsewhere", () => {
    const paths = everyOk({
      entries: ["hone.eslint.d.mts", "src/hone.eslint.d.mts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeEslintDMts, srcHoneEslintDMts] = paths.value;

    const judged = mapRequestToJudgedRequest({
      engineRequest: {
        files: [honeEslintDMts, srcHoneEslintDMts],
        trackedPaths: [honeEslintDMts, srcHoneEslintDMts],
      },
      outputs: [honeEslintDMts],
    });

    expect(judged).toEqual({
      files: [srcHoneEslintDMts],
      trackedPaths: [srcHoneEslintDMts],
    });
  });

  it("gives back the request unchanged when no output is listed", () => {
    const paths = everyOk({
      entries: ["src/source.ts", "package.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [sourceTs, packageJson] = paths.value;

    const judged = mapRequestToJudgedRequest({
      engineRequest: {
        files: [sourceTs],
        trackedPaths: [sourceTs, packageJson],
      },
      outputs: [],
    });

    expect(judged).toEqual({
      files: [sourceTs],
      trackedPaths: [sourceTs, packageJson],
    });
  });
});
