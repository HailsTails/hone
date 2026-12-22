import { describe, expect, it } from "vitest";

import type { CatalogueFile } from "../../../src/infrastructure/content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { principlesPageOf } from "./principles-page.ts";

describe("principlesPageOf", () => {
  it("renders each principle with its prose and the rules under it, accepted before proposed", () => {
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/install/rules" });
    const file: CatalogueFile = {
      version: 1,
      principles: [
        { name: "one-place-decides", title: "One place decides" },
        { name: "tests-are-ours", title: "Tests are ours" },
        { name: "no-hidden-effects", title: "No hidden effects" },
      ],
      rules: [
        { name: "one-job", title: "One job", principle: "one-place-decides", standing: "proposed" },
        {
          name: "doer-or-orchestrator",
          title: "Doer or orchestrator",
          principle: "one-place-decides",
          standing: "accepted",
        },
        {
          name: "effects-named",
          title: "Effects named",
          principle: "no-hidden-effects",
          standing: "proposed",
        },
      ],
      cases: [],
      recipes: [],
      recordKinds: [],
      symptoms: [],
      clauses: [],
      checks: [],
      namedBans: [],
    };

    const principlesPage = principlesPageOf({
      file,
      path,
      prose: new Map([
        [
          "principles/one-place-decides.md",
          "- **Must hold:** One decision, one unit. See [the rule](../rules/doer-or-orchestrator.md).",
        ],
      ]),
    });

    expect(principlesPage).toEqual({
      path: "rules/principles.md",
      text: expect.stringMatching(
        /\n## One place decides\n\n- \*\*Must hold:\*\* One decision, one unit\. See \[the rule\]\(rules\/doer-or-orchestrator\.md\)\.\n(?:(?!proposed)[^[])*\[Doer or orchestrator\]\(rules\.md#doer-or-orchestrator\)[^[]*proposed[^[]*\[One job\]\(rules\.md#one-job\)[^[]*\n## Tests are ours\n[^[]*\n## No hidden effects\n[^[]*proposed[^[]*\[Effects named\]\(rules\.md#effects-named\)[^[]*$/isu,
      ),
    });
  });
});
