import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/rule-set-facts.ts";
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
  it("states the record for the symptom's authorised-locations file, its why chain as given", () => {
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const file = createRepoPath("src/adapters/webhook.ts");
    assert(file.outcome === "ok");
    const request: AuthoriseRequest = {
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
      file: file.value,
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whys: WHYS,
      rootCause: "The root.",
      rootEvidence: "`git grep root` shows src/root.ts:9",
      readback: "The root, therefore five.",
      owner: "capture 01a0b421",
    };

    const addition = createAuthorisedAddition({ request, recordsFolder: recordsFolder.value });

    expect(addition).toEqual({
      outcome: "ok",
      value: {
        file: "hone-records/authorised-locations/claimed-type.json",
        record: {
          kind: "authorised-location",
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

  it("files the record under the records folder it is given", () => {
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const webhook = createRepoPath("src/adapters/webhook.ts");
    assert(webhook.outcome === "ok");
    const request: AuthoriseRequest = {
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
      file: webhook.value,
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whys: WHYS,
      rootCause: "The root.",
      rootEvidence: "`git grep root` shows src/root.ts:9",
      readback: "The root, therefore five.",
      owner: "capture 01a0b421",
    };

    const addition = createAuthorisedAddition({ request, recordsFolder: recordsFolder.value });

    assert(addition.outcome === "ok");
    expect(addition.value.file).toBe("config/records/authorised-locations/claimed-type.json");
  });

  it("states a team's outside party and files it in the team's folder", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const file = createRepoPath("src/adapters/schemas.ts");
    assert(file.outcome === "ok");
    const request: AuthoriseRequest = {
      answers: { ruleSet: { name: acme.value }, name: "outside-import" },
      file: file.value,
      outsideParty: "zod",
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whys: WHYS,
      rootCause: "The root.",
      rootEvidence: "`git grep root` shows src/root.ts:9",
      readback: "The root, therefore five.",
      owner: "capture 01a0b421",
    };

    const addition = createAuthorisedAddition({ request, recordsFolder: recordsFolder.value });

    expect(addition).toEqual({
      outcome: "ok",
      value: {
        file: "hone-records/acme/authorised-locations/outside-import.json",
        record: {
          kind: "authorised-location",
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
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const file = createRepoPath("src/adapters/webhook.ts");
    assert(file.outcome === "ok");
    const request: AuthoriseRequest = {
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#unlisted-cast-site" },
      file: file.value,
      targetType: "Event",
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whys: WHYS,
      rootCause: "The root.",
      rootEvidence: "`git grep root` shows src/root.ts:9",
      readback: "The root, therefore five.",
      owner: "capture 01a0b421",
    };

    const addition = createAuthorisedAddition({ request, recordsFolder: recordsFolder.value });

    expect(addition).toEqual({
      outcome: "ok",
      value: {
        file: "hone-records/authorised-locations/claimed-type.json",
        record: {
          kind: "authorised-location",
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

  it("states the flagged names a location binds", () => {
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const file = createRepoPath("src/adapters/webhook.ts");
    assert(file.outcome === "ok");
    const request: AuthoriseRequest = {
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#unlisted-cast-site" },
      file: file.value,
      flaggedNames: ["GIT_DIR", "PATH"],
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whys: WHYS,
      rootCause: "The root.",
      rootEvidence: "`git grep root` shows src/root.ts:9",
      readback: "The root, therefore five.",
      owner: "capture 01a0b421",
    };

    const addition = createAuthorisedAddition({ request, recordsFolder: recordsFolder.value });

    expect(addition).toEqual({
      outcome: "ok",
      value: {
        file: "hone-records/authorised-locations/claimed-type.json",
        record: {
          kind: "authorised-location",
          answers: "claimed-type#unlisted-cast-site",
          file: "src/adapters/webhook.ts",
          flaggedNames: ["GIT_DIR", "PATH"],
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

  it("states the pattern a location binds", () => {
    const paths = { recordsFolder: "hone-records", file: "src/import/rows.ts" };
    assert(areRepoPaths(paths));
    const { recordsFolder, file } = paths;
    const request: AuthoriseRequest = {
      answers: { ruleSet: TOOL_RULE_SET, name: "duplicate-decision#regular-expression-restated" },
      file,
      pattern: "/^\\d+$/u",
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whys: WHYS,
      rootCause: "The root.",
      rootEvidence: "`git grep root` shows src/root.ts:9",
      readback: "The root, therefore five.",
      owner: "capture 01a0b421",
    };

    const addition = createAuthorisedAddition({ request, recordsFolder });

    expect(addition).toEqual({
      outcome: "ok",
      value: {
        file: "hone-records/authorised-locations/duplicate-decision.json",
        record: {
          kind: "authorised-location",
          answers: "duplicate-decision#regular-expression-restated",
          file: "src/import/rows.ts",
          pattern: "/^\\d+$/u",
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
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const file = createRepoPath("src/adapters/webhook.ts");
    assert(file.outcome === "ok");
    const request: AuthoriseRequest = {
      answers: { ruleSet: TOOL_RULE_SET, name: "Not A Name" },
      file: file.value,
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whys: WHYS,
      rootCause: "The root.",
      rootEvidence: "`git grep root` shows src/root.ts:9",
      readback: "The root, therefore five.",
      owner: "capture 01a0b421",
    };

    const addition = createAuthorisedAddition({ request, recordsFolder: recordsFolder.value });

    expect(addition).toEqual({
      outcome: "failed",
      error: {
        kind: "not-a-records-name",
        folder: "hone-records/authorised-locations",
        name: "Not A Name",
      },
    });
  });
});
