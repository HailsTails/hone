import { assert, describe, expect, it } from "vitest";

import type { Check, Symptom } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { createRuleSetName } from "../../rule-set/create-rule-set-name.ts";
import type {
  AuthorisedLocation,
  AuthorisedLocationLack,
  Carried,
  Debt,
  DependencyRecord,
  Deviation,
  PlacedRecord,
} from "./hone-record.ts";
import {
  createUniqueRecord,
  mapRecordToIdentityPlace,
  sameRecordIdentity,
} from "./record-identity.ts";

const SYMPTOM: Symptom = {
  ruleSet: "hone",
  name: "claimed-type",
  title: "Claimed type",
  seen: "Seen.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

describe("mapRecordToIdentityPlace", () => {
  it("places a debt at its file", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const record: Debt = {
      kind: "debt",
      symptom: SYMPTOM,
      reach: { reaches: "whole-symptom" },
      file: aFile.value,
      holding: { held: "stated" },
    };

    const place = mapRecordToIdentityPlace({ record });

    expect(place).toBe("file:src/a.ts");
  });

  it("places a dependency record at its dependency", () => {
    const record: DependencyRecord = {
      kind: "dependency-record",
      dependency: "zod",
      nativeWay: "hand-written parsing",
      whyNotEnough: "Each adapter would repeat its checks.",
    };

    const place = mapRecordToIdentityPlace({ record });

    expect(place).toBe("dependency:zod");
  });
});

describe("sameRecordIdentity", () => {
  const DEBT = {
    kind: "debt",
    symptom: SYMPTOM,
    reach: { reaches: "whole-symptom" },
    holding: { held: "stated" },
  } satisfies Omit<Debt, "file">;

  it("holds two debts on the same symptom of the same rule set at one file to be the same", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const sameness = sameRecordIdentity({
      left: { ...DEBT, file: aFile.value },
      right: { ...DEBT, file: aFile.value },
    });

    expect(sameness).toBe("same");
  });

  it("holds a team's debt different from Hone's on a symptom of the same name at one file", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");

    const sameness = sameRecordIdentity({
      left: { ...DEBT, file: aFile.value },
      right: {
        ...DEBT,
        file: aFile.value,
        symptom: { ...SYMPTOM, ruleSet: { name: acme.value } },
      },
    });

    expect(sameness).toBe("different");
  });

  it("holds a team's deviation different from Hone's from a recipe of the same name at one file", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");

    const deviation: Deviation = {
      kind: "deviation",
      recipe: { ruleSet: "hone", name: "functional-iteration" },
      file: aFile.value,
      reasonFails: "Fails.",
      evidence: "Evidence.",
      ruleHolds: "Holds.",
    };

    const sameness = sameRecordIdentity({
      left: deviation,
      right: {
        ...deviation,
        recipe: { ...deviation.recipe, ruleSet: { name: acme.value } },
      },
    });

    expect(sameness).toBe("different");
  });
});

describe("sameRecordIdentity, an authorised location bound to an outside party", () => {
  const IMPORTS: Symptom = { ...SYMPTOM, name: "outside-import-past-a-boundary" };

  const IMPORT_CHECK: Check = {
    name: "import-or-require",
    symptom: IMPORTS,
    page: "outside-import-past-a-boundary/import-or-require.md",
    engines: [],
    forms: [],
    findingSpecifics: ["outside-party"],
  };

  const ZOD_HOLDING: Carried<AuthorisedLocationLack> = {
    held: "carried",
    entry: { reason: "zod stays here." },
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  };

  const ZOD_LOCATION = {
    kind: "authorised-location",
    symptom: IMPORTS,
    reach: { reaches: "one-check", check: IMPORT_CHECK },
    holding: {
      binding: { "outside-party": { kind: "package", dependency: "zod" } },
      held: "carried",
      entry: { reason: "zod stays here." },
      lacks: ["case", "owes", "whyChain"],
      standing: { judgement: "unjudged", cause: "base-not-measured" },
    },
  } satisfies Omit<AuthorisedLocation, "file">;

  it("holds two with the same answers and file and different parties to be different", () => {
    const schemasFile = createRepoPath("src/adapters/schemas.ts");
    assert(schemasFile.outcome === "ok");
    const uuidLocation: AuthorisedLocation = {
      ...ZOD_LOCATION,
      file: schemasFile.value,
      holding: {
        ...ZOD_HOLDING,
        binding: { "outside-party": { kind: "package", dependency: "uuid" } },
      },
    };

    const sameness = sameRecordIdentity({
      left: { ...ZOD_LOCATION, file: schemasFile.value },
      right: uuidLocation,
    });

    expect(sameness).toBe("different");
  });

  it("holds two with the same answers, file and party to be the same", () => {
    const schemasFile = createRepoPath("src/adapters/schemas.ts");
    assert(schemasFile.outcome === "ok");
    const restated: AuthorisedLocation = {
      ...ZOD_LOCATION,
      file: schemasFile.value,
      holding: {
        ...ZOD_HOLDING,
        binding: { "outside-party": { kind: "package", dependency: "zod" } },
      },
    };

    const sameness = sameRecordIdentity({
      left: { ...ZOD_LOCATION, file: schemasFile.value },
      right: restated,
    });

    expect(sameness).toBe("same");
  });

  it("holds a scheme different from a module of that scheme", () => {
    const schemasFile = createRepoPath("src/adapters/schemas.ts");
    assert(schemasFile.outcome === "ok");
    const scheme: AuthorisedLocation = {
      ...ZOD_LOCATION,
      file: schemasFile.value,
      holding: {
        ...ZOD_HOLDING,
        binding: { "outside-party": { kind: "scheme", scheme: "node:" } },
      },
    };
    const module: AuthorisedLocation = {
      ...ZOD_LOCATION,
      file: schemasFile.value,
      holding: {
        ...ZOD_HOLDING,
        binding: { "outside-party": { kind: "scheme-module", specifier: "node:fs" } },
      },
    };

    const sameness = sameRecordIdentity({ left: scheme, right: module });

    expect(sameness).toBe("different");
  });

  it.each([
    { name: "RowShape and RowShape", right: { "target-type": "RowShape" }, sameness: "same" },
    {
      name: "RowShape and OtherShape",
      right: { "target-type": "OtherShape" },
      sameness: "different",
    },
    { name: "RowShape and none", right: {}, sameness: "different" },
  ] as const)("holds two bound to target types $name to be $sameness", ({ right, sameness }) => {
    const schemasFile = createRepoPath("src/adapters/schemas.ts");
    assert(schemasFile.outcome === "ok");
    const leftLocation: AuthorisedLocation = {
      ...ZOD_LOCATION,
      file: schemasFile.value,
      holding: { ...ZOD_HOLDING, binding: { "target-type": "RowShape" } },
    };
    const rightLocation: AuthorisedLocation = {
      ...ZOD_LOCATION,
      file: schemasFile.value,
      holding: { ...ZOD_HOLDING, binding: right },
    };

    const held = sameRecordIdentity({ left: leftLocation, right: rightLocation });

    expect(held).toBe(sameness);
  });

  it.each([
    { name: "the same names in another order", right: ["PATH", "GIT_DIR"], sameness: "same" },
    { name: "one name replaced", right: ["GIT_DIR", "HOME"], sameness: "different" },
    { name: "one name fewer", right: ["GIT_DIR"], sameness: "different" },
    { name: "one name more", right: ["GIT_DIR", "PATH", "HOME"], sameness: "different" },
  ] as const)(
    "holds one bound to flagged names and one with $name to be $sameness",
    ({ right, sameness }) => {
      const schemasFile = createRepoPath("src/adapters/schemas.ts");
      assert(schemasFile.outcome === "ok");
      const leftLocation: AuthorisedLocation = {
        ...ZOD_LOCATION,
        file: schemasFile.value,
        holding: { ...ZOD_HOLDING, binding: { "flagged-name": ["GIT_DIR", "PATH"] } },
      };
      const rightLocation: AuthorisedLocation = {
        ...ZOD_LOCATION,
        file: schemasFile.value,
        holding: { ...ZOD_HOLDING, binding: { "flagged-name": right } },
      };

      const held = sameRecordIdentity({ left: leftLocation, right: rightLocation });

      expect(held).toBe(sameness);
    },
  );

  it.each([
    { name: "the same pattern", right: "/^\\d+$/u", sameness: "same" },
    { name: "the pattern with other flags", right: "/^\\d+$/", sameness: "different" },
  ] as const)(
    "holds one bound to a pattern and one bound to $name to be $sameness",
    ({ right, sameness }) => {
      const schemasFile = createRepoPath("src/adapters/schemas.ts");
      assert(schemasFile.outcome === "ok");
      const leftLocation: AuthorisedLocation = {
        ...ZOD_LOCATION,
        file: schemasFile.value,
        holding: { ...ZOD_HOLDING, binding: { pattern: "/^\\d+$/u" } },
      };
      const rightLocation: AuthorisedLocation = {
        ...ZOD_LOCATION,
        file: schemasFile.value,
        holding: { ...ZOD_HOLDING, binding: { pattern: right } },
      };

      const held = sameRecordIdentity({ left: leftLocation, right: rightLocation });

      expect(held).toBe(sameness);
    },
  );

  it.each([
    { name: "the same config", right: "packages/web/tsconfig.json", sameness: "same" },
    { name: "another config", right: "packages/api/tsconfig.json", sameness: "different" },
  ] as const)(
    "holds one bound to a referencing config and one bound to $name to be $sameness",
    ({ right, sameness }) => {
      const schemasFile = createRepoPath("src/adapters/schemas.ts");
      assert(schemasFile.outcome === "ok");
      const leftLocation: AuthorisedLocation = {
        ...ZOD_LOCATION,
        file: schemasFile.value,
        holding: { ...ZOD_HOLDING, binding: { "referenced-from": "packages/web/tsconfig.json" } },
      };
      const rightLocation: AuthorisedLocation = {
        ...ZOD_LOCATION,
        file: schemasFile.value,
        holding: { ...ZOD_HOLDING, binding: { "referenced-from": right } },
      };

      const held = sameRecordIdentity({ left: leftLocation, right: rightLocation });

      expect(held).toBe(sameness);
    },
  );

  it("holds an authorised location different from debt on the same check and file", () => {
    const schemasFile = createRepoPath("src/adapters/schemas.ts");
    assert(schemasFile.outcome === "ok");
    const debt: Debt = {
      kind: "debt",
      symptom: IMPORTS,
      reach: { reaches: "one-check", check: IMPORT_CHECK },
      file: schemasFile.value,
      holding: { held: "stated" },
    };

    const sameness = sameRecordIdentity({
      left: { ...ZOD_LOCATION, file: schemasFile.value },
      right: debt,
    });

    expect(sameness).toBe("different");
  });
});

describe("createUniqueRecord", () => {
  it("refuses a record whose identity an earlier record holds, naming the first", () => {
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const orderFile = createRepoPath("src/order.ts");
    assert(orderFile.outcome === "ok");
    const invoiceFile = createRepoPath("src/invoice.ts");
    assert(invoiceFile.outcome === "ok");
    const symptom = { ruleSet: "hone", name: "claimed-type" } as const;
    const orderDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: {
        kind: "debt",
        symptom,
        reach: { reaches: "whole-symptom" },
        file: orderFile.value,
        holding: { held: "stated" },
      },
    };
    const invoiceDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 1 },
      record: {
        kind: "debt",
        symptom,
        reach: { reaches: "whole-symptom" },
        file: invoiceFile.value,
        holding: { held: "stated" },
      },
    };
    const orderSecond: PlacedRecord = { ...orderDebt, place: { file: debtFile.value, index: 2 } };
    const orderAgain: PlacedRecord = { ...orderDebt, place: { file: debtFile.value, index: 3 } };

    const judged = {
      unique: createUniqueRecord({ placed: invoiceDebt, earlier: [orderDebt] }),
      again: createUniqueRecord({
        placed: orderAgain,
        earlier: [invoiceDebt, orderDebt, orderSecond],
      }),
    };

    expect(judged).toEqual({
      unique: { outcome: "ok", value: invoiceDebt },
      again: { outcome: "failed", error: { kind: "duplicate", of: orderDebt.place } },
    });
  });
});
