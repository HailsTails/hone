import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { mapRequestToJudgedRequest } from "./judged-request.ts";

describe("mapRequestToJudgedRequest", () => {
  it("leaves the listed outputs out of the files judged and the tracked paths", () => {
    const source = createRepoPath("src/source.ts");
    assert(source.outcome === "ok");
    const module = createRepoPath("hone.eslint.mjs");
    assert(module.outcome === "ok");
    const declarations = createRepoPath("hone.eslint.d.mts");
    assert(declarations.outcome === "ok");

    const judged = mapRequestToJudgedRequest({
      engineRequest: {
        files: [source.value, declarations.value],
        trackedPaths: [source.value, module.value, declarations.value],
      },
      outputs: [module.value, declarations.value],
    });

    expect(judged).toEqual({
      files: ["src/source.ts"],
      trackedPaths: ["src/source.ts"],
    });
  });

  it("keeps an authored file named as an output elsewhere", () => {
    const rootDeclarations = createRepoPath("hone.eslint.d.mts");
    assert(rootDeclarations.outcome === "ok");
    const authored = createRepoPath("src/hone.eslint.d.mts");
    assert(authored.outcome === "ok");

    const judged = mapRequestToJudgedRequest({
      engineRequest: {
        files: [rootDeclarations.value, authored.value],
        trackedPaths: [rootDeclarations.value, authored.value],
      },
      outputs: [rootDeclarations.value],
    });

    expect(judged).toEqual({
      files: ["src/hone.eslint.d.mts"],
      trackedPaths: ["src/hone.eslint.d.mts"],
    });
  });

  it("gives back the request unchanged when no output is listed", () => {
    const source = createRepoPath("src/source.ts");
    assert(source.outcome === "ok");
    const manifest = createRepoPath("package.json");
    assert(manifest.outcome === "ok");

    const judged = mapRequestToJudgedRequest({
      engineRequest: {
        files: [source.value],
        trackedPaths: [source.value, manifest.value],
      },
      outputs: [],
    });

    expect(judged).toEqual({
      files: ["src/source.ts"],
      trackedPaths: ["src/source.ts", "package.json"],
    });
  });
});
