import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import { mapRequestToJudgedRequest } from "./judged-request.ts";

const BINDING = {
  address: "name-off-its-casing#naming-convention",
  ruleSet: TOOL_RULE_SET,
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/name-off-its-casing/naming-convention",
  settings: { module: "naming-convention.ts" },
  settingValues: {},
} satisfies Omit<CheckBinding, "edition">;

describe("mapRequestToJudgedRequest", () => {
  it("leaves the listed outputs out of the files judged and the tracked paths", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const source = createRepoPath("src/source.ts");
    assert(source.outcome === "ok");
    const module = createRepoPath("hone.eslint.mjs");
    assert(module.outcome === "ok");
    const declarations = createRepoPath("hone.eslint.d.mts");
    assert(declarations.outcome === "ok");

    const judged = mapRequestToJudgedRequest({
      engineRequest: {
        judged: [{ binding, files: [source.value, declarations.value] }],
        trackedPaths: [source.value, module.value, declarations.value],
      },
      outputs: [module.value, declarations.value],
    });

    expect(judged).toEqual({
      judged: [{ binding, files: ["src/source.ts"] }],
      trackedPaths: ["src/source.ts"],
    });
  });

  it("keeps an authored file named as an output elsewhere", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const rootDeclarations = createRepoPath("hone.eslint.d.mts");
    assert(rootDeclarations.outcome === "ok");
    const authored = createRepoPath("src/hone.eslint.d.mts");
    assert(authored.outcome === "ok");

    const judged = mapRequestToJudgedRequest({
      engineRequest: {
        judged: [{ binding, files: [rootDeclarations.value, authored.value] }],
        trackedPaths: [rootDeclarations.value, authored.value],
      },
      outputs: [rootDeclarations.value],
    });

    expect(judged).toEqual({
      judged: [{ binding, files: ["src/hone.eslint.d.mts"] }],
      trackedPaths: ["src/hone.eslint.d.mts"],
    });
  });

  it("gives back the request unchanged when no output is listed", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const source = createRepoPath("src/source.ts");
    assert(source.outcome === "ok");
    const manifest = createRepoPath("package.json");
    assert(manifest.outcome === "ok");

    const judged = mapRequestToJudgedRequest({
      engineRequest: {
        judged: [{ binding, files: [source.value] }],
        trackedPaths: [source.value, manifest.value],
      },
      outputs: [],
    });

    expect(judged).toEqual({
      judged: [{ binding, files: ["src/source.ts"] }],
      trackedPaths: ["src/source.ts", "package.json"],
    });
  });
});
