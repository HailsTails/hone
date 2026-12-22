import { assert, describe, expect, it } from "vitest";

import { createCatalogueName } from "../../../src/domain/language-layer/catalogue-name.ts";
import type { CatalogueFile } from "../../../src/infrastructure/content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { recipesPageOf } from "./recipes-page.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/install/rules" });

const FILE: CatalogueFile = {
  version: 1,
  principles: [
    { name: "one-place-decides", title: "One place decides" },
    { name: "tests-are-ours", title: "Tests are ours" },
  ],
  rules: [
    {
      name: "doer-or-orchestrator",
      title: "Doer or orchestrator",
      principle: "one-place-decides",
      standing: "accepted",
    },
    { name: "one-job", title: "One job", principle: "one-place-decides", standing: "accepted" },
  ],
  cases: [],
  recipes: [
    {
      name: "composition-root",
      title: "Composition root",
      serves: [{ rule: "doer-or-orchestrator" }],
      standing: "accepted",
      reason: { text: "Adapters are built once.", standing: "accepted" },
    },
    {
      name: "seam",
      title: "Seam",
      serves: [{ principle: "one-place-decides" }],
      standing: "accepted",
      reason: { text: "Seams split.", standing: "proposed" },
    },
  ],
  recordKinds: [],
  symptoms: [],
  clauses: [],
  checks: [],
  namedBans: [],
};

describe("recipesPageOf", () => {
  it("renders the recipes serving a principle, then those serving each of its rules, leaving out what no recipe serves", () => {
    const page = recipesPageOf({
      file: FILE,
      path: PATH,
      prose: new Map([
        [
          "typescript/recipes/composition-root.md",
          "- **Method:** One entry builds; see [the port](port-in-a-module-of-its-own.md).",
        ],
      ]),
    });

    expect(page).toEqual({
      path: "rules/typescript/recipes.md",
      text: expect.stringMatching(
        /^(?!.*Tests are ours)(?!.*One job).*\n## One place decides\n\n### Seam\n[^#]*proposed[^#]*Seams split\.\n\n### Doer or orchestrator\n\n#### Composition root\n(?:(?!proposed)[^#])*Adapters are built once\.\n\n- \*\*Method:\*\* One entry builds; see \[the port\]\(recipes\/port-in-a-module-of-its-own\.md\)\.\n$/su,
      ),
    });
  });

  it("lists a recipe's examples by the check and form each answers, above its prose", () => {
    const rebinding = createCatalogueName("rebinding");
    assert(rebinding.outcome === "ok");
    const branchInATest = createCatalogueName("branch-in-a-test");
    assert(branchInATest.outcome === "ok");
    const testBody = createCatalogueName("test-body");
    assert(testBody.outcome === "ok");
    const file: CatalogueFile = {
      ...FILE,
      recipes: [
        {
          name: "composition-root",
          title: "Composition root",
          serves: [{ rule: "doer-or-orchestrator" }],
          standing: "accepted",
          reason: { text: "Adapters are built once.", standing: "accepted" },
          examples: [
            {
              anchor: "a-let",
              answers: [
                {
                  check: {
                    symptom: rebinding.value,
                    check: testBody.value,
                  },
                  form: "a-let",
                },
                {
                  check: {
                    symptom: branchInATest.value,
                    check: testBody.value,
                  },
                  form: "a-ternary",
                },
              ],
            },
            {
              anchor: "a-switch",
              answers: [
                {
                  check: {
                    symptom: branchInATest.value,
                    check: testBody.value,
                  },
                  form: "a-switch",
                },
              ],
            },
          ],
        },
      ],
    };

    const page = recipesPageOf({
      file,
      path: PATH,
      prose: new Map([["typescript/recipes/composition-root.md", "- **Method:** One."]]),
    });

    expect(page).toEqual({
      path: "rules/typescript/recipes.md",
      text: expect.stringMatching(
        /\n#### Composition root\n[^#[]*Adapters are built once\.\n[^[]*\[a-let\]\(recipes\/composition-root\.md#a-let\)[^[]*\[rebinding#test-body a-let\]\(symptoms\/rebinding\/test-body\.md#a-let\)[^[]*\[branch-in-a-test#test-body a-ternary\]\(symptoms\/branch-in-a-test\/test-body\.md#a-ternary\)[^[]*\[a-switch\]\(recipes\/composition-root\.md#a-switch\)[^[]*\[branch-in-a-test#test-body a-switch\]\(symptoms\/branch-in-a-test\/test-body\.md#a-switch\)[^[]*\n- \*\*Method:\*\* One\.\n$/u,
      ),
    });
  });

  it("nests a recipe's page headings under the recipe's own", () => {
    const page = recipesPageOf({
      file: FILE,
      path: PATH,
      prose: new Map([
        ["typescript/recipes/seam.md", "One.\n\n## Shape\n\n### Inner"],
        ["typescript/recipes/composition-root.md", "Two.\n\n## Shape\n\n### Inner"],
      ]),
    });

    expect(page).toEqual({
      path: "rules/typescript/recipes.md",
      text: expect.stringMatching(
        /\n### Seam\n.*\nOne\.\n\n#### Shape\n\n##### Inner\n.*\n#### Composition root\n.*\nTwo\.\n\n##### Shape\n\n###### Inner\n$/su,
      ),
    });
  });

  it("lists a recipe under each rule it serves", () => {
    const page = recipesPageOf({
      file: {
        ...FILE,
        cases: [],
        recipes: [
          {
            name: "composition-root",
            title: "Composition root",
            serves: [{ rule: "doer-or-orchestrator" }, { rule: "one-job" }],
            standing: "accepted",
            reason: { text: "Adapters are built once.", standing: "accepted" },
          },
        ],
      },
      path: PATH,
      prose: new Map(),
    });

    expect(page).toEqual({
      path: "rules/typescript/recipes.md",
      text: expect.stringMatching(
        /\n### Doer or orchestrator\n\n#### Composition root\n[^#]*Adapters are built once\.\n\n### One job\n\n#### Composition root\n[^#]*Adapters are built once\.\n$/u,
      ),
    });
  });
});
