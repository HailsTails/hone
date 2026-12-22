import { assert, describe, expect, it } from "vitest";

import { createCheckNames } from "../../../src/domain/language-layer/check-address-text.ts";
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

  it("lists a recipe's examples by the check and form each answers, then each example under it, with the headings of each page nested under its own", () => {
    const letCheck = createCheckNames({ symptom: "rebinding", check: "test-body" });
    assert(letCheck !== undefined);
    const branchCheck = createCheckNames({ symptom: "branch-in-a-test", check: "test-body" });
    assert(branchCheck !== undefined);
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
              name: "a-let",
              title: "A let",
              answers: [
                { check: letCheck, form: "a-let" },
                { check: branchCheck, form: "a-ternary" },
              ],
            },
            {
              name: "a-switch",
              title: "A switch",
              answers: [{ check: branchCheck, form: "a-switch" }],
            },
          ],
        },
      ],
    };

    const page = recipesPageOf({
      file,
      path: PATH,
      prose: new Map([
        ["typescript/recipes/composition-root.md", "- **Method:** One.\n\n## Notes"],
        [
          "typescript/recipes/composition-root/a-switch.md",
          "Write [the port](../port-in-a-module-of-its-own.md) out.\n\n## By case",
        ],
      ]),
    });

    expect(page).toEqual({
      path: "rules/typescript/recipes.md",
      text: expect.stringMatching(
        /\n#### Composition root\n[^#[]*Adapters are built once\.\n[^[]*\[A let\]\(recipes\/composition-root\/a-let\.md\)[^[]*\[rebinding#test-body a-let\]\(symptoms\/rebinding\/test-body\.md#a-let\)[^[]*\[branch-in-a-test#test-body a-ternary\]\(symptoms\/branch-in-a-test\/test-body\.md#a-ternary\)[^[]*\[A switch\]\(recipes\/composition-root\/a-switch\.md\)[^[]*\[branch-in-a-test#test-body a-switch\]\(symptoms\/branch-in-a-test\/test-body\.md#a-switch\)[^[]*\n- \*\*Method:\*\* One\.\n\n##### Notes\n\n##### A let\n\n##### A switch\n\nWrite \[the port\]\(recipes\/port-in-a-module-of-its-own\.md\) out\.\n\n###### By case\n$/u,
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
