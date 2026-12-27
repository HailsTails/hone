import { assert, describe, expect, it } from "vitest";

import type { ClauseAddress } from "../../../src/domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../../../src/domain/rule-set/upgrade/create-clause-address.ts";
import type {
  CatalogueFile,
  SymptomWire,
} from "../../../src/infrastructure/content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import { checkTodayOf } from "./check-today.ts";

const CHECKED: SymptomWire = {
  name: "checked",
  title: "Checked",
  group: "Group",
  seen: "A thing seen.",
  mayIndicate: [{ case: "does-one-job", points: [{ principle: "one-place-decides" }] }],
  breachUsuallySits: "in the unit",
  seenBy: ["syntax"],
  recipes: [],
  correctUses: [],
};

const PERSON_FIRST: SymptomWire = {
  ...CHECKED,
  name: "person-first",
  title: "Person first",
  seenBy: ["person", "types"],
};

const REVIEWED: SymptomWire = {
  ...CHECKED,
  name: "reviewed",
  title: "Reviewed",
  seenBy: ["types"],
};

const SEEN_ONLY_BY_A_CHECKED_CLAUSE: SymptomWire = {
  ...CHECKED,
  name: "seen-only-by-a-checked-clause",
  title: "Seen only by a checked clause",
};

const UNSEEN: SymptomWire = { ...CHECKED, name: "unseen", title: "Unseen" };

const createFile = (request: {
  readonly checkedClause: ClauseAddress;
  readonly reviewClause: ClauseAddress;
}): CatalogueFile => ({
  version: 1,
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [CHECKED, PERSON_FIRST, REVIEWED, SEEN_ONLY_BY_A_CHECKED_CLAUSE, UNSEEN],
  clauses: [
    {
      clause: request.checkedClause,
      sight: {
        kind: "symptom-by-form",
        forms: [{ form: "Form", symptom: "seen-only-by-a-checked-clause" }],
      },
    },
    {
      clause: request.reviewClause,
      sight: {
        kind: "method",
        recipe: "composition-root",
        outcomeSeenBy: ["reviewed", "person-first"],
      },
    },
  ],
  checks: [
    {
      symptom: "checked",
      name: "a-check",
      clause: request.checkedClause,
    },
  ],
  namedBans: [],
});

describe("checkTodayOf", () => {
  it("reuses a check the symptom already has", () => {
    const checkedClause = createClauseAddress("CD-1#checked-clause");
    assert(checkedClause.outcome === "ok");
    const reviewClause = createClauseAddress("CD-2#review-clause");
    assert(reviewClause.outcome === "ok");
    const file = createFile({
      checkedClause: checkedClause.value,
      reviewClause: reviewClause.value,
    });

    const checkToday = checkTodayOf({ file, symptom: CHECKED });

    expect(checkToday).toBe("reuse");
  });

  it("is partial when every check the symptom has states what it misses", () => {
    const checkedClause = createClauseAddress("CD-1#checked-clause");
    assert(checkedClause.outcome === "ok");
    const reviewClause = createClauseAddress("CD-2#review-clause");
    assert(reviewClause.outcome === "ok");
    const file: CatalogueFile = {
      ...createFile({ checkedClause: checkedClause.value, reviewClause: reviewClause.value }),
      checks: [
        {
          symptom: "checked",
          name: "a-check",
          clause: checkedClause.value,
          misses: "the `let` form.",
        },
      ],
    };

    const checkToday = checkTodayOf({ file, symptom: CHECKED });

    expect(checkToday).toBe("partial");
  });

  it("reuses the checks when one of them misses nothing, though another states a miss", () => {
    const checkedClause = createClauseAddress("CD-1#checked-clause");
    assert(checkedClause.outcome === "ok");
    const reviewClause = createClauseAddress("CD-2#review-clause");
    assert(reviewClause.outcome === "ok");
    const file: CatalogueFile = {
      ...createFile({ checkedClause: checkedClause.value, reviewClause: reviewClause.value }),
      checks: [
        {
          symptom: "checked",
          name: "a-check",
          clause: checkedClause.value,
          misses: "the `let` form.",
        },
        {
          symptom: "checked",
          name: "b-check",
          clause: checkedClause.value,
        },
      ],
    };

    const checkToday = checkTodayOf({ file, symptom: CHECKED });

    expect(checkToday).toBe("reuse");
  });

  it("leaves to review alone a symptom a person sees first, even when a clause sees it", () => {
    const checkedClause = createClauseAddress("CD-1#checked-clause");
    assert(checkedClause.outcome === "ok");
    const reviewClause = createClauseAddress("CD-2#review-clause");
    assert(reviewClause.outcome === "ok");
    const file = createFile({
      checkedClause: checkedClause.value,
      reviewClause: reviewClause.value,
    });

    const checkToday = checkTodayOf({ file, symptom: PERSON_FIRST });

    expect(checkToday).toBe("only review");
  });

  it("reviews a symptom that a clause with no check sees", () => {
    const checkedClause = createClauseAddress("CD-1#checked-clause");
    assert(checkedClause.outcome === "ok");
    const reviewClause = createClauseAddress("CD-2#review-clause");
    assert(reviewClause.outcome === "ok");
    const file = createFile({
      checkedClause: checkedClause.value,
      reviewClause: reviewClause.value,
    });

    const checkToday = checkTodayOf({ file, symptom: REVIEWED });

    expect(checkToday).toBe("review");
  });

  it("needs a new check for a symptom seen only by a clause that has a check", () => {
    const checkedClause = createClauseAddress("CD-1#checked-clause");
    assert(checkedClause.outcome === "ok");
    const reviewClause = createClauseAddress("CD-2#review-clause");
    assert(reviewClause.outcome === "ok");
    const file = createFile({
      checkedClause: checkedClause.value,
      reviewClause: reviewClause.value,
    });

    const checkToday = checkTodayOf({ file, symptom: SEEN_ONLY_BY_A_CHECKED_CLAUSE });

    expect(checkToday).toBe("new");
  });

  it("needs a new check for a symptom no clause sees", () => {
    const checkedClause = createClauseAddress("CD-1#checked-clause");
    assert(checkedClause.outcome === "ok");
    const reviewClause = createClauseAddress("CD-2#review-clause");
    assert(reviewClause.outcome === "ok");
    const file = createFile({
      checkedClause: checkedClause.value,
      reviewClause: reviewClause.value,
    });

    const checkToday = checkTodayOf({ file, symptom: UNSEEN });

    expect(checkToday).toBe("new");
  });
});
