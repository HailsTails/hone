import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { mapRequestToJudgedRequest } from "./judged-request.ts";

describe("mapRequestToJudgedRequest", () => {
  it("leaves the listed outputs out of the files judged and the tracked paths", () => {
    const paths = everyOk({
      entries: ["src/source.ts", "hone.eslint.mjs", "hone.eslint.d.mts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, module, declarations] = paths.value;

    const judged = mapRequestToJudgedRequest({
      engineRequest: {
        files: [source, declarations],
        trackedPaths: [source, module, declarations],
      },
      outputs: [module, declarations],
    });

    expect(judged).toEqual({
      files: ["src/source.ts"],
      trackedPaths: ["src/source.ts"],
    });
  });

  it("keeps an authored file named as an output elsewhere", () => {
    const paths = everyOk({
      entries: ["hone.eslint.d.mts", "src/hone.eslint.d.mts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [rootDeclarations, authored] = paths.value;

    const judged = mapRequestToJudgedRequest({
      engineRequest: {
        files: [rootDeclarations, authored],
        trackedPaths: [rootDeclarations, authored],
      },
      outputs: [rootDeclarations],
    });

    expect(judged).toEqual({
      files: ["src/hone.eslint.d.mts"],
      trackedPaths: ["src/hone.eslint.d.mts"],
    });
  });

  it("gives back the request unchanged when no output is listed", () => {
    const paths = everyOk({
      entries: ["src/source.ts", "package.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, manifest] = paths.value;

    const judged = mapRequestToJudgedRequest({
      engineRequest: {
        files: [source],
        trackedPaths: [source, manifest],
      },
      outputs: [],
    });

    expect(judged).toEqual({
      files: ["src/source.ts"],
      trackedPaths: ["src/source.ts", "package.json"],
    });
  });
});
