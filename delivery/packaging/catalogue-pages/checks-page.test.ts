import { assert, describe, expect, it } from "vitest";

import type { ClauseAddress } from "../../../src/domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../../../src/domain/rule-set/upgrade/create-clause-address.ts";
import type { CatalogueFile } from "../../../src/infrastructure/content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { addressedCheckOf, checksPageOf } from "./checks-page.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/install/rules" });

const createFile = (request: {
  readonly anyCast: ClauseAddress;
  readonly nonNull: ClauseAddress;
}): CatalogueFile => ({
  version: 1,
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [
    {
      name: "claimed-type",
      title: "Claimed type",
      group: "Claimed types",
      seen: "An `as T` cast.",
      mayIndicate: [{ case: "does-one-job", points: [{ principle: "one-place-decides" }] }],
      breachUsuallySits: "in the declaration",
      seenBy: ["syntax"],
      recipes: [],
      correctUses: [],
    },
    {
      name: "absence-as-state",
      title: "Absence as state",
      group: "Loose types",
      seen: "A null.",
      mayIndicate: [{ case: "does-one-job", points: [{ principle: "one-place-decides" }] }],
      breachUsuallySits: "in the type",
      seenBy: ["person"],
      recipes: [],
      correctUses: [],
    },
  ],
  clauses: [],
  checks: [
    {
      symptom: "claimed-type",
      name: "cast-to-any",
      clause: request.anyCast,
    },
    {
      symptom: "claimed-type",
      name: "non-null-assertions",
      clause: request.nonNull,
    },
  ],
  namedBans: [],
});

describe("checksPageOf", () => {
  it("renders each check under its symptom with its prose, leaving out a symptom with no checks", () => {
    const anyCast = createClauseAddress("CD-1#any-cast");
    assert(anyCast.outcome === "ok");
    const nonNull = createClauseAddress("CD-1#non-null");
    assert(nonNull.outcome === "ok");
    const file = createFile({ anyCast: anyCast.value, nonNull: nonNull.value });

    const checksPage = checksPageOf({
      bindings: new Map(),
      file,
      path: PATH,
      prose: new Map([
        [
          "typescript/symptoms/claimed-type/cast-to-any.md",
          "- **Misses:** casts in [tests](../../../rules/tests-stub-ports.md).",
        ],
      ]),
    });

    expect(checksPage).toEqual({
      path: "rules/typescript/checks.md",
      text: expect.stringMatching(
        /^(?!.*Absence as state).*\n## Claimed type\n\n### cast-to-any\n\n- \*\*Misses:\*\* casts in \[tests\]\(\.\.\/rules\/tests-stub-ports\.md\)\.\n\n### non-null-assertions\n$/su,
      ),
    });
  });

  it("lists a check's margin facts above its prose, in the order flags beyond the symptom, misses, settings traced to", () => {
    const anyCast = createClauseAddress("CD-1#any-cast");
    assert(anyCast.outcome === "ok");
    const nonNull = createClauseAddress("CD-1#non-null");
    assert(nonNull.outcome === "ok");
    const file: CatalogueFile = {
      ...createFile({ anyCast: anyCast.value, nonNull: nonNull.value }),
      checks: [
        {
          symptom: "claimed-type",
          name: "cast-to-any",
          clause: anyCast.value,
          settingsTracedTo: "none.",
          misses: "casts in strings.",
          flagsBeyondTheSymptom: "`as const`.",
        },
      ],
    };

    const checksPage = checksPageOf({
      bindings: new Map(),
      file,
      path: PATH,
      prose: new Map([
        ["typescript/symptoms/claimed-type/cast-to-any.md", "## Fix\n\nDeclare it."],
      ]),
    });

    expect(checksPage).toEqual({
      path: "rules/typescript/checks.md",
      text: expect.stringMatching(
        /\n### cast-to-any\n\n- [^\n]*`as const`\.\n- [^\n]*casts in strings\.\n- [^\n]*none\.\n\n## Fix\n\nDeclare it\.\n$/u,
      ),
    });
  });

  it("lists the engines bound to each check, leaving out the line for a check no engine runs", () => {
    const anyCast = createClauseAddress("CD-1#any-cast");
    assert(anyCast.outcome === "ok");
    const nonNull = createClauseAddress("CD-1#non-null");
    assert(nonNull.outcome === "ok");
    const file = createFile({ anyCast: anyCast.value, nonNull: nonNull.value });

    const checksPage = checksPageOf({
      bindings: new Map([["claimed-type#cast-to-any", [{ name: "walker" }, { name: "eslint" }]]]),
      file,
      path: PATH,
      prose: new Map(),
    });

    expect(checksPage).toEqual({
      path: "rules/typescript/checks.md",
      text: expect.stringMatching(
        /\n### cast-to-any\n\n- [^\n]*`walker`[^\n]*`eslint`[^\n]*\n\n### non-null-assertions\n$/u,
      ),
    });
  });
});

describe("checksPageOf, over a check that declares forms", () => {
  it("lists the forms the check holds, with no clause seeing them, between its engines and its margin", () => {
    const anyCast = createClauseAddress("CD-1#any-cast");
    assert(anyCast.outcome === "ok");
    const nonNull = createClauseAddress("CD-1#non-null");
    assert(nonNull.outcome === "ok");

    const page = checksPageOf({
      bindings: new Map([["claimed-type#cast-to-any", [{ name: "walker" }]]]),
      file: {
        ...createFile({ anyCast: anyCast.value, nonNull: nonNull.value }),
        checks: [
          {
            symptom: "claimed-type",
            name: "cast-to-any",
            forms: ["an-as-cast", "an-angle-cast"],
            misses: "strings.",
          },
        ],
      },
      path: PATH,
      prose: new Map(),
    });

    expect(page).toEqual({
      path: "rules/typescript/checks.md",
      text: expect.stringMatching(
        /\n### cast-to-any\n\n- [^\n]*`walker`[^\n]*\n- [^\n]*`an-as-cast`[^\n]*`an-angle-cast`[^\n]*\n- [^\n]*strings\.\n$/u,
      ),
    });
  });
});

describe("addressedCheckOf", () => {
  it("addresses a check by its name and its symptom's name", () => {
    const addressedCheck = addressedCheckOf({ symptom: "claimed-type", name: "cast-to-any" });

    expect(addressedCheck).toEqual({
      name: "cast-to-any",
      symptom: { name: "claimed-type" },
    });
  });
});
