import { describe, expect, it } from "vitest";

import type { CheckAddressText } from "../../../src/domain/language-layer/check-address-text.ts";
import type {
  CatalogueFile,
  SymptomWire,
} from "../../../src/infrastructure/content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import { mapSymptomToCheckToday } from "./check-today.ts";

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

const UNSEEN: SymptomWire = { ...CHECKED, name: "unseen", title: "Unseen" };

const FILE: CatalogueFile = {
  version: 1,
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [CHECKED, PERSON_FIRST, REVIEWED, UNSEEN],
  checks: [
    {
      symptom: "checked",
      name: "a-check",
    },
  ],
  namedBans: [],
};

const REVIEW_ONLY_CHECKS: readonly CheckAddressText[] = [
  "reviewed#review-clause",
  "person-first#review-clause",
];

describe("mapSymptomToCheckToday", () => {
  it("reuses a check the symptom already has", () => {
    const checkToday = mapSymptomToCheckToday({
      file: FILE,
      reviewOnlyChecks: REVIEW_ONLY_CHECKS,
      symptom: CHECKED,
    });

    expect(checkToday).toBe("reuse");
  });

  it("is partial when every check the symptom has states what it misses", () => {
    const file: CatalogueFile = {
      ...FILE,
      checks: [
        {
          symptom: "checked",
          name: "a-check",
          misses: "the `let` form.",
        },
      ],
    };

    const checkToday = mapSymptomToCheckToday({
      file,
      reviewOnlyChecks: REVIEW_ONLY_CHECKS,
      symptom: CHECKED,
    });

    expect(checkToday).toBe("partial");
  });

  it("reuses the checks when one of them misses nothing, though another states a miss", () => {
    const file: CatalogueFile = {
      ...FILE,
      checks: [
        {
          symptom: "checked",
          name: "a-check",
          misses: "the `let` form.",
        },
        {
          symptom: "checked",
          name: "b-check",
        },
      ],
    };

    const checkToday = mapSymptomToCheckToday({
      file,
      reviewOnlyChecks: REVIEW_ONLY_CHECKS,
      symptom: CHECKED,
    });

    expect(checkToday).toBe("reuse");
  });

  it("leaves to review alone a symptom a person sees first, even when a review-only check names it", () => {
    const checkToday = mapSymptomToCheckToday({
      file: FILE,
      reviewOnlyChecks: REVIEW_ONLY_CHECKS,
      symptom: PERSON_FIRST,
    });

    expect(checkToday).toBe("only review");
  });

  it("reviews a symptom a review-only check names", () => {
    const checkToday = mapSymptomToCheckToday({
      file: FILE,
      reviewOnlyChecks: REVIEW_ONLY_CHECKS,
      symptom: REVIEWED,
    });

    expect(checkToday).toBe("review");
  });

  it("needs a new check for a symptom no check and no review-only check names", () => {
    const checkToday = mapSymptomToCheckToday({
      file: FILE,
      reviewOnlyChecks: REVIEW_ONLY_CHECKS,
      symptom: UNSEEN,
    });

    expect(checkToday).toBe("new");
  });
});
