import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { ruleSetNameOf } from "../../domain/rule-set/rule-set-name-of.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import { createAuthorisedAddition } from "./authorised-addition.ts";

const WHYS: AuthoriseRequest["whys"] = [
  { why: "Why one?", because: "Because one.", evidence: "src/one.ts:1" },
  { why: "Why two?", because: "Because two.", evidence: "src/two.ts:2" },
  { why: "Why three?", because: "Because three.", evidence: "src/three.ts:3" },
  { why: "Why four?", because: "Because four.", evidence: "src/four.ts:4" },
  { why: "Why five?", because: "Because five.", evidence: "src/five.ts:5" },
];

describe("the record a person's authorise arguments state", () => {
  it("states the entry for the symptom's authorised-locations file, its why chain as given", () => {
    const webhookFile = createRepoPath("src/adapters/webhook.ts");
    assert(webhookFile.outcome === "ok");

    const request: AuthoriseRequest = {
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
      file: webhookFile.value,
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whys: WHYS,
      rootCause: "The root.",
      rootEvidence: "`git grep root` shows src/root.ts:9",
      readback: "The root, therefore five.",
      owner: "capture 01a0b421",
    };

    const addition = createAuthorisedAddition({ request });

    expect(addition).toEqual({
      outcome: "ok",
      value: {
        file: "hone-records/authorised-locations/claimed-type.json",
        entry: {
          answers: "claimed-type#cast-expressions",
          file: "src/adapters/webhook.ts",
          case: "gives-a-value-its-type",
          owes: "declared-not-asserted",
          whyChain: {
            whys: WHYS,
            rootCause: "The root.",
            rootEvidence: "`git grep root` shows src/root.ts:9",
            readback: "The root, therefore five.",
            owner: "capture 01a0b421",
          },
        },
      },
    });
  });

  it("states a team's outside party and files it in the team's folder", () => {
    const schemasFile = createRepoPath("src/adapters/schemas.ts");
    assert(schemasFile.outcome === "ok");

    const request: AuthoriseRequest = {
      answers: { ruleSet: { name: ruleSetNameOf("acme") }, name: "outside-import" },
      file: schemasFile.value,
      outsideParty: "zod",
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whys: WHYS,
      rootCause: "The root.",
      rootEvidence: "`git grep root` shows src/root.ts:9",
      readback: "The root, therefore five.",
      owner: "capture 01a0b421",
    };

    const addition = createAuthorisedAddition({ request });

    expect(addition).toEqual({
      outcome: "ok",
      value: {
        file: "hone-records/acme/authorised-locations/outside-import.json",
        entry: {
          answers: "outside-import",
          file: "src/adapters/schemas.ts",
          outsideParty: "zod",
          case: "gives-a-value-its-type",
          owes: "declared-not-asserted",
          whyChain: {
            whys: WHYS,
            rootCause: "The root.",
            rootEvidence: "`git grep root` shows src/root.ts:9",
            readback: "The root, therefore five.",
            owner: "capture 01a0b421",
          },
        },
      },
    });
  });

  it("states the target type a cast location binds", () => {
    const webhookFile = createRepoPath("src/adapters/webhook.ts");
    assert(webhookFile.outcome === "ok");

    const request: AuthoriseRequest = {
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#unlisted-cast-site" },
      file: webhookFile.value,
      targetType: "Event",
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whys: WHYS,
      rootCause: "The root.",
      rootEvidence: "`git grep root` shows src/root.ts:9",
      readback: "The root, therefore five.",
      owner: "capture 01a0b421",
    };

    const addition = createAuthorisedAddition({ request });

    expect(addition).toEqual({
      outcome: "ok",
      value: {
        file: "hone-records/authorised-locations/claimed-type.json",
        entry: {
          answers: "claimed-type#unlisted-cast-site",
          file: "src/adapters/webhook.ts",
          targetType: "Event",
          case: "gives-a-value-its-type",
          owes: "declared-not-asserted",
          whyChain: {
            whys: WHYS,
            rootCause: "The root.",
            rootEvidence: "`git grep root` shows src/root.ts:9",
            readback: "The root, therefore five.",
            owner: "capture 01a0b421",
          },
        },
      },
    });
  });

  it("refuses a symptom whose name cannot name a records file", () => {
    const webhookFile = createRepoPath("src/adapters/webhook.ts");
    assert(webhookFile.outcome === "ok");
    const authorisedLocationsFolder = createRepoPath("hone-records/authorised-locations");
    assert(authorisedLocationsFolder.outcome === "ok");

    const request: AuthoriseRequest = {
      answers: { ruleSet: TOOL_RULE_SET, name: "Not A Name" },
      file: webhookFile.value,
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whys: WHYS,
      rootCause: "The root.",
      rootEvidence: "`git grep root` shows src/root.ts:9",
      readback: "The root, therefore five.",
      owner: "capture 01a0b421",
    };

    const addition = createAuthorisedAddition({ request });

    expect(addition).toEqual({
      outcome: "failed",
      error: {
        kind: "not-a-records-name",
        folder: authorisedLocationsFolder.value,
        name: "Not A Name",
      },
    });
  });
});
