import { describe, expect, it } from "vitest";

import type { CatalogueFile } from "../../../src/infrastructure/content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { rulesPageOf } from "./rules-page.ts";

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
    { name: "one-job", title: "One job", principle: "one-place-decides", standing: "proposed" },
  ],
  cases: [
    {
      name: "does-one-job",
      title: "Does one job",
      standing: "accepted",
      owes: [{ rule: "doer-or-orchestrator" }],
    },
    {
      name: "takes-a-dependency",
      title: "Takes a dependency",
      standing: "proposed",
      owes: [{ rule: "doer-or-orchestrator" }],
    },
    {
      name: "writes-tests",
      title: "Writes tests",
      standing: "accepted",
      owes: [{ principle: "tests-are-ours" }],
    },
  ],
  recipes: [
    {
      name: "composition-root",
      title: "Composition root",
      serves: [{ rule: "doer-or-orchestrator" }],
      standing: "accepted",
      reason: { text: "Adapters are built once.", standing: "accepted" },
    },
    {
      name: "stub-each-port",
      title: "Stub each port",
      serves: [{ principle: "tests-are-ours" }],
      standing: "accepted",
      reason: { text: "Tests own their stubs.", standing: "accepted" },
    },
  ],
  recordKinds: [],
  symptoms: [],
  clauses: [],
  checks: [],
  namedBans: [],
};

describe("rulesPageOf", () => {
  it("renders each rule under its principle with its prose and the cases it serves, leaving out a principle with no rules", () => {
    const rulesPage = rulesPageOf({
      file: FILE,
      path: PATH,
      prose: new Map([
        [
          "rules/doer-or-orchestrator.md",
          "- **What must hold:** A doer does. See [the case](../cases/does-one-job.md).",
        ],
      ]),
    });

    expect(rulesPage).toEqual({
      path: "rules/rules.md",
      text: expect.stringMatching(
        /^(?!.*Tests are ours)(?!.*Writes tests).*\n## One place decides\n\n### Doer or orchestrator\n\n- \*\*What must hold:\*\* A doer does\. See \[the case\]\(cases\/does-one-job\.md\)\.\n[^#]*Does one job\W+Takes a dependency\W+proposed[^#]*\n### One job\n[^#]*proposed[^#]*$/isu,
      ),
    });
  });

  it("names no recipe under a rule a recipe serves, since a rule names nothing of one language", () => {
    const page = rulesPageOf({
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
      path: "rules/rules.md",
      text: expect.stringMatching(
        /^(?!.*Composition root).*\n### Doer or orchestrator\n.*\n### One job\n/su,
      ),
    });
  });
});
