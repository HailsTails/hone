import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { createRuleSetName } from "../../../../domain/rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../../../domain/rule-set/rule-set-facts.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { createReviewProjectionText } from "./review-projection.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

describe("createReviewProjectionText", () => {
  it("writes each check the review engine runs, with its title and the symptom, rule and lens files as paths from the repository root", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/repo/node_modules/@hailstails/hone");
    assert(installRoot.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");

    const text = createReviewProjectionText({
      path: PATH,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      link: { kind: "unlinked" },
      checks: [
        {
          name: "review",
          symptom: {
            ruleSet: TOOL_RULE_SET,
            name: "duplicate-decision",
            title: "Duplicate decision",
          },
          engines: [{ name: "walker" }, { name: "review" }],
          review: {
            symptomFile:
              "/repo/node_modules/@hailstails/hone/rules/typescript/symptoms/duplicate-decision.md",
            pointFiles: [
              "/repo/node_modules/@hailstails/hone/rules/rules/one-reason-per-module.md",
              "../elsewhere/rules/rules/one-word-everywhere.md",
            ],
            lenses: ["naming", "test-structure"],
          },
        },
        {
          name: "closed-list-restated",
          symptom: {
            ruleSet: TOOL_RULE_SET,
            name: "duplicate-decision",
            title: "Duplicate decision",
          },
          engines: [{ name: "walker" }],
          review: { pointFiles: [], lenses: [] },
        },
        {
          name: "review",
          symptom: { ruleSet: { name: acme.value }, name: "team-only", title: "Team only" },
          engines: [{ name: "review" }],
          review: { pointFiles: [], lenses: [] },
        },
      ],
      bindings: [
        { address: "duplicate-decision#review", engine: "review", ruleSet: TOOL_RULE_SET },
        {
          address: "duplicate-decision#closed-list-restated",
          engine: "walker",
          ruleSet: TOOL_RULE_SET,
        },
        { address: "team-only#review", engine: "review", ruleSet: { name: acme.value } },
      ],
    });

    expect(text).toBe(`{
  "version": 1,
  "checks": [
    {
      "check": "duplicate-decision#review",
      "title": "Duplicate decision",
      "symptom": "node_modules/@hailstails/hone/rules/typescript/symptoms/duplicate-decision.md",
      "rules": [
        "node_modules/@hailstails/hone/rules/rules/one-reason-per-module.md",
        "../elsewhere/rules/rules/one-word-everywhere.md"
      ],
      "lenses": [
        {
          "name": "naming",
          "file": "node_modules/@hailstails/hone/methods/lenses/naming.md"
        },
        {
          "name": "test-structure",
          "file": "node_modules/@hailstails/hone/methods/lenses/test-structure.md"
        }
      ]
    },
    {
      "check": "acme/team-only#review",
      "title": "Team only",
      "rules": [],
      "lenses": []
    }
  ]
}
`);
  });

  it("writes the files of an install that pnpm keeps in its own folder through the package's link in node_modules, so a change of version or peers leaves them as they were", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(
      "/repo/node_modules/.pnpm/@hailstails+hone@3.2.0_eslint@10/node_modules/@hailstails/hone",
    );
    assert(installRoot.outcome === "ok");

    const text = createReviewProjectionText({
      path: PATH,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      link: {
        kind: "linked",
        installRoot: installRoot.value,
        linkRoot: "/repo/node_modules/@hailstails/hone",
      },
      checks: [
        {
          name: "review",
          symptom: {
            ruleSet: TOOL_RULE_SET,
            name: "duplicate-decision",
            title: "Duplicate decision",
          },
          engines: [{ name: "review" }],
          review: {
            symptomFile:
              "/repo/node_modules/.pnpm/@hailstails+hone@3.2.0_eslint@10/node_modules/@hailstails/hone/rules/typescript/symptoms/duplicate-decision.md",
            pointFiles: [],
            lenses: ["naming"],
          },
        },
      ],
      bindings: [
        { address: "duplicate-decision#review", engine: "review", ruleSet: TOOL_RULE_SET },
      ],
    });

    expect(text).toBe(`{
  "version": 1,
  "checks": [
    {
      "check": "duplicate-decision#review",
      "title": "Duplicate decision",
      "symptom": "node_modules/@hailstails/hone/rules/typescript/symptoms/duplicate-decision.md",
      "rules": [],
      "lenses": [
        {
          "name": "naming",
          "file": "node_modules/@hailstails/hone/methods/lenses/naming.md"
        }
      ]
    }
  ]
}
`);
  });

  it("writes only the check of the rule set its binding names, though another rule set holds a check of the same name", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");

    const text = createReviewProjectionText({
      path: PATH,
      repoRoot: repoRoot.value,
      installRoot: repoRoot.value,
      link: { kind: "unlinked" },
      checks: [
        {
          name: "review",
          symptom: { ruleSet: TOOL_RULE_SET, name: "port-named", title: "Hone's port named" },
          engines: [{ name: "review" }],
          review: { pointFiles: [], lenses: [] },
        },
        {
          name: "review",
          symptom: {
            ruleSet: { name: acme.value },
            name: "port-named",
            title: "Acme's port named",
          },
          engines: [{ name: "review" }],
          review: { pointFiles: [], lenses: [] },
        },
      ],
      bindings: [{ address: "port-named#review", engine: "review", ruleSet: { name: acme.value } }],
    });

    expect(text).toBe(`{
  "version": 1,
  "checks": [
    {
      "check": "acme/port-named#review",
      "title": "Acme's port named",
      "rules": [],
      "lenses": []
    }
  ]
}
`);
  });

  it("writes files with forward slashes on Windows, keeping a file on another drive whole", () => {
    const repoRoot = createAbsoluteRoot("C:\\repo");
    assert(repoRoot.outcome === "ok");

    const text = createReviewProjectionText({
      path: createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" }),
      repoRoot: repoRoot.value,
      installRoot: repoRoot.value,
      link: { kind: "unlinked" },
      checks: [
        {
          name: "review",
          symptom: {
            ruleSet: TOOL_RULE_SET,
            name: "duplicate-decision",
            title: "Duplicate decision",
          },
          engines: [{ name: "review" }],
          review: {
            symptomFile: "C:\\repo\\rules\\typescript\\symptoms\\duplicate-decision.md",
            pointFiles: ["D:\\rules\\one-word-everywhere.md"],
            lenses: ["naming"],
          },
        },
      ],
      bindings: [
        { address: "duplicate-decision#review", engine: "review", ruleSet: TOOL_RULE_SET },
      ],
    });

    expect(text).toBe(`{
  "version": 1,
  "checks": [
    {
      "check": "duplicate-decision#review",
      "title": "Duplicate decision",
      "symptom": "rules/typescript/symptoms/duplicate-decision.md",
      "rules": [
        "D:/rules/one-word-everywhere.md"
      ],
      "lenses": [
        {
          "name": "naming",
          "file": "methods/lenses/naming.md"
        }
      ]
    }
  ]
}
`);
  });

  it("writes no check when the review engine runs none", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");

    const text = createReviewProjectionText({
      path: PATH,
      repoRoot: repoRoot.value,
      installRoot: repoRoot.value,
      link: { kind: "unlinked" },
      checks: [
        {
          name: "closed-list-restated",
          symptom: {
            ruleSet: TOOL_RULE_SET,
            name: "duplicate-decision",
            title: "Duplicate decision",
          },
          engines: [{ name: "walker" }],
          review: { pointFiles: [], lenses: [] },
        },
      ],
      bindings: [
        {
          address: "duplicate-decision#closed-list-restated",
          engine: "walker",
          ruleSet: TOOL_RULE_SET,
        },
      ],
    });

    expect(text).toBe(`{
  "version": 1,
  "checks": []
}
`);
  });
});
