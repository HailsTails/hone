import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { createOxlintProjection } from "./oxlint-projection.ts";

describe("createOxlintProjection", () => {
  it("limits selected rules to TypeScript and projects answers relative to the package", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const answered = createRepoPath("packages/app/src/debt.ts");
    assert(answered.outcome === "ok");
    const config = createRepoPath("packages/app/.oxlintrc.json");
    assert(config.outcome === "ok");
    const projectionFile = createRepoPath("packages/app/hone.oxlint.json");
    assert(projectionFile.outcome === "ok");
    const rootFile = createRepoPath("root.ts");
    assert(rootFile.outcome === "ok");

    const projection = createOxlintProjection({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: {
        folder: "packages/app",
        config: config.value,
        file: projectionFile.value,
        files: [answered.value],
      },
      rules: [
        {
          rule: { kind: "native", id: "typescript/no-explicit-any", options: [] },
          binding: {
            ruleSet: TOOL_RULE_SET,
            engine: "oxlint",
            checkOptions: { kind: "none" },
            address: "untyped-value#explicit-any",
            pieceRoot: "/install/explicit-any",
            anchor: { kind: "keyword", keyword: "any" },
            settings: { rule: "typescript/no-explicit-any" },
            checkSettings: {},
            edition: firstEdition.value,
          },
        },
      ],
      answers: [
        {
          ruleSet: TOOL_RULE_SET,
          symptom: "untyped-value",
          check: "explicit-any",
          file: answered.value,
        },
        { ruleSet: TOOL_RULE_SET, symptom: "untyped-value", file: rootFile.value },
      ],
    });

    expect(projection.config).toEqual({
      jsPlugins: [],
      overrides: [
        { files: ["**/*.{ts,tsx,mts,cts}"], rules: { "typescript/no-explicit-any": ["error"] } },
        { files: ["./src/debt.ts"], rules: { "typescript/no-explicit-any": "off" } },
      ],
    });
  });
});
