import { assert, describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import {
  clauseAddressText,
  compareClauseAddresses,
} from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseId } from "../../../domain/rule-set/upgrade/create-clause-id.ts";
import { createDisciplineId } from "../../../domain/rule-set/upgrade/create-discipline-id.ts";
import { readVersionOneDocumentFields } from "../version-one-rule-sets/version-one-document-fields.ts";
import {
  clauseAddressObjectSchema,
  clauseAddressSchema,
  clauseAddressTextSchema,
} from "./clause-address.ts";

describe("clauseAddressSchema", () => {
  it("reads a text with no rule-set prefix as the shared rule set", () => {
    const address = clauseAddressSchema.parse("CD-14#no-class-syntax");

    expect(address).toEqual({
      ruleSet: "hone",
      discipline: "CD-14",
      clause: "no-class-syntax",
    });
  });

  it("reads the hone prefix as the same address as no prefix", () => {
    const address = clauseAddressSchema.parse("hone/CD-15#loops");

    expect(address).toEqual({
      ruleSet: TOOL_RULE_SET,
      discipline: "CD-15",
      clause: "loops",
    });
  });

  it("reads shared as an ordinary team rule-set name", () => {
    const address = clauseAddressSchema.parse("shared/CD-14#no-class-syntax");

    expect(address).toEqual({
      ruleSet: { name: "shared" },
      discipline: "CD-14",
      clause: "no-class-syntax",
    });
  });

  it("refuses an object that declares hone as a named rule set", () => {
    const parsed = clauseAddressObjectSchema.safeParse({
      ruleSet: { name: "hone" },
      discipline: "CD-14",
      clause: "no-class-syntax",
    });

    expect(parsed.success).toBe(false);
  });

  it("reads a prefixed text as that named rule set", () => {
    const address = clauseAddressSchema.parse("probe/PD-1#no-tmp-files");

    expect(address).toEqual({
      ruleSet: { name: "probe" },
      discipline: "PD-1",
      clause: "no-tmp-files",
    });
  });

  it.each([
    "",
    "CD-14",
    "CD-14#",
    "#no-class-syntax",
    "cd-14#no-class-syntax",
    "CD-14#No-class",
    "CD-14#no-class#syntax",
    "CD-14 #no-class-syntax",
    "/CD-14#no-class-syntax",
    "Probe/CD-14#no-class-syntax",
    "probe/team/CD-14#no-class-syntax",
    "probe//CD-14#no-class-syntax",
    "Hone/CD-14#no-class-syntax",
  ])("refuses %j as text that is not a clause address", (text) => {
    const read = readVersionOneDocumentFields({ schema: clauseAddressSchema, document: text });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: [],
          refusal: { kind: "text-misformed", form: "clause-address" },
        },
      ],
    });
  });

  it("refuses a value that is not text", () => {
    const parsed = clauseAddressSchema.safeParse({
      ruleSet: "hone",
      discipline: "CD-14",
      clause: "no-class-syntax",
    });

    expect(parsed.success).toBe(false);
  });
});

describe("clauseAddressTextSchema", () => {
  it("takes the text of a clause address as it is", () => {
    const text = "hone/CD-14#no-class-syntax";

    const read = clauseAddressTextSchema.parse(text);

    expect(read).toBe("hone/CD-14#no-class-syntax");
  });

  it("refuses text that is not a clause address", () => {
    const text = "CD-14";

    const read = readVersionOneDocumentFields({ schema: clauseAddressTextSchema, document: text });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: [],
          refusal: { kind: "text-misformed", form: "clause-address" },
        },
      ],
    });
  });
});

describe("clauseAddressText", () => {
  it("formats the hone prefix back to the bare form", () => {
    const cd15 = createDisciplineId("CD-15");
    assert(cd15.outcome === "ok");
    const loops = createClauseId("loops");
    assert(loops.outcome === "ok");

    const text = clauseAddressText({
      address: { ruleSet: TOOL_RULE_SET, discipline: cd15.value, clause: loops.value },
    });

    expect(text).toBe("CD-15#loops");
  });

  it.each(["CD-14#no-class-syntax", "probe/PD-1#no-tmp-files"])(
    "formats the address read from %j back to the same text",
    (text) => {
      const address = clauseAddressSchema.parse(text);

      const formatted = clauseAddressText({ address });

      expect(formatted).toBe(text);
    },
  );
});

describe("compareClauseAddresses", () => {
  it("is same for the hone-prefixed and bare forms", () => {
    const cd15 = createDisciplineId("CD-15");
    assert(cd15.outcome === "ok");
    const loops = createClauseId("loops");
    assert(loops.outcome === "ok");

    const same = compareClauseAddresses({
      left: { ruleSet: TOOL_RULE_SET, discipline: cd15.value, clause: loops.value },
      right: { ruleSet: TOOL_RULE_SET, discipline: cd15.value, clause: loops.value },
    });

    expect(same).toBe("same");
  });

  it.each(["CD-14#no-class-syntax", "probe/PD-1#no-tmp-files"])(
    "is same for two separately read addresses of %j",
    (text) => {
      const left = clauseAddressSchema.parse(text);
      const right = clauseAddressSchema.parse(text);

      const same = compareClauseAddresses({ left, right });

      expect(same).toBe("same");
    },
  );

  it.each([
    { part: "rule set", left: "CD-14#no-class-syntax", right: "probe/CD-14#no-class-syntax" },
    {
      part: "rule-set name",
      left: "probe/CD-14#no-class-syntax",
      right: "team/CD-14#no-class-syntax",
    },
    { part: "discipline", left: "CD-14#no-class-syntax", right: "CD-15#no-class-syntax" },
    { part: "clause", left: "CD-14#no-class-syntax", right: "CD-14#no-class-keyword" },
  ])("is different when the $part differs", ({ left, right }) => {
    const leftAddress = clauseAddressSchema.parse(left);
    const rightAddress = clauseAddressSchema.parse(right);

    const same = compareClauseAddresses({ left: leftAddress, right: rightAddress });

    expect(same).toBe("different");
  });
});
