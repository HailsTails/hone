import { assert, describe, expect, it } from "vitest";

import type { ExceptionRecord } from "../../../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { mapRecordsToOffBlocks } from "./version-one-off-blocks.ts";

const createAuthorisedLocation = (request: {
  readonly file: RepoPath;
  readonly clause: ClauseAddress;
}): ExceptionRecord => ({
  kind: "authorised-location",
  file: request.file,
  clause: request.clause,
  mechanism: "eslint",
  reason: "the wrapping factory for the library",
});

const createClauseWide = (request: { readonly clause: ClauseAddress }): ExceptionRecord => ({
  kind: "clause-wide-carve-out",
  clause: request.clause,
  mechanism: "eslint",
  reason: "the clause is carved out everywhere",
  whyChain: {
    whys: [
      { why: "why one", because: "because one", evidence: "evidence one" },
      { why: "why two", because: "because two", evidence: "evidence two" },
      { why: "why three", because: "because three", evidence: "evidence three" },
      { why: "why four", because: "because four", evidence: "evidence four" },
      { why: "why five", because: "because five", evidence: "evidence five" },
    ],
    rootCause: "the root cause",
    owner: "the owner",
  },
});

describe("mapRecordsToOffBlocks", () => {
  it("gives files sharing one clause set one block, with the files sorted", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const second = createRepoPath("src/b.ts");
    assert(second.outcome === "ok");
    const first = createRepoPath("src/a.ts");
    assert(first.outcome === "ok");
    const records = [
      createAuthorisedLocation({ file: second.value, clause: classSyntax.value }),
      createAuthorisedLocation({ file: first.value, clause: classSyntax.value }),
    ];

    const blocks = mapRecordsToOffBlocks({
      records,
      rules: [{ address: classSyntax.value, ruleId: "hone/no-class-authoring" }],
    });

    expect(blocks).toEqual([
      {
        category: "file-records",
        label: "CD-14#class-syntax",
        ruleIds: ["hone/no-class-authoring"],
        scope: { kind: "files", files: ["src/a.ts", "src/b.ts"] },
      },
    ]);
  });

  it("orders files and rule ids by code unit, so an upper case name precedes a lower case one", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const upperFile = createRepoPath("src/B.ts");
    assert(upperFile.outcome === "ok");
    const lowerFile = createRepoPath("src/a.ts");
    assert(lowerFile.outcome === "ok");
    const records = [
      createAuthorisedLocation({ file: lowerFile.value, clause: classSyntax.value }),
      createAuthorisedLocation({ file: upperFile.value, clause: classSyntax.value }),
    ];

    const blocks = mapRecordsToOffBlocks({
      records,
      rules: [
        { address: classSyntax.value, ruleId: "hone/a-rule" },
        { address: classSyntax.value, ruleId: "hone/B-rule" },
      ],
    });

    expect(blocks).toEqual([
      {
        category: "file-records",
        label: "CD-14#class-syntax",
        ruleIds: ["hone/B-rule", "hone/a-rule"],
        scope: { kind: "files", files: ["src/B.ts", "src/a.ts"] },
      },
    ]);
  });

  it("gives two clause sets two blocks ordered by label", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const forOf = createClauseAddress("CD-15#for-of");
    assert(forOf.outcome === "ok");
    const classFile = createRepoPath("src/class.ts");
    assert(classFile.outcome === "ok");
    const loopFile = createRepoPath("src/loop.ts");
    assert(loopFile.outcome === "ok");
    const records = [
      createAuthorisedLocation({ file: loopFile.value, clause: forOf.value }),
      createAuthorisedLocation({ file: classFile.value, clause: classSyntax.value }),
    ];

    const blocks = mapRecordsToOffBlocks({
      records,
      rules: [
        { address: forOf.value, ruleId: "loops/no-for-of" },
        { address: classSyntax.value, ruleId: "hone/no-class-authoring" },
      ],
    });

    expect(blocks).toEqual([
      {
        category: "file-records",
        label: "CD-14#class-syntax",
        ruleIds: ["hone/no-class-authoring"],
        scope: { kind: "files", files: ["src/class.ts"] },
      },
      {
        category: "file-records",
        label: "CD-15#for-of",
        ruleIds: ["loops/no-for-of"],
        scope: { kind: "files", files: ["src/loop.ts"] },
      },
    ]);
  });

  it("labels a file with two clauses by both sorted and deduplicated, with the rule ids of those clauses sorted and deduplicated", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const forOf = createClauseAddress("CD-15#for-of");
    assert(forOf.outcome === "ok");
    const file = createRepoPath("src/factory.ts");
    assert(file.outcome === "ok");
    const records = [
      createAuthorisedLocation({ file: file.value, clause: forOf.value }),
      createAuthorisedLocation({ file: file.value, clause: classSyntax.value }),
      createAuthorisedLocation({ file: file.value, clause: forOf.value }),
    ];

    const blocks = mapRecordsToOffBlocks({
      records,
      rules: [
        { address: forOf.value, ruleId: "hone/no-for-of" },
        { address: classSyntax.value, ruleId: "hone/no-class-authoring" },
        { address: classSyntax.value, ruleId: "hone/no-for-of" },
      ],
    });

    expect(blocks).toEqual([
      {
        category: "file-records",
        label: "CD-14#class-syntax, CD-15#for-of",
        ruleIds: ["hone/no-class-authoring", "hone/no-for-of"],
        scope: { kind: "files", files: ["src/factory.ts"] },
      },
    ]);
  });

  it("gives a clause with no rule an empty list of rule ids", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const file = createRepoPath("src/factory.ts");
    assert(file.outcome === "ok");
    const records = [
      createAuthorisedLocation({ file: file.value, clause: classSyntax.value }),
      createClauseWide({ clause: classSyntax.value }),
    ];

    const blocks = mapRecordsToOffBlocks({ records, rules: [] });

    expect(blocks).toEqual([
      {
        category: "file-records",
        label: "CD-14#class-syntax",
        ruleIds: [],
        scope: { kind: "files", files: ["src/factory.ts"] },
      },
      {
        category: "clause-wide-carve-out",
        label: "CD-14#class-syntax",
        ruleIds: [],
        scope: { kind: "every-file" },
      },
    ]);
  });

  it("follows the file blocks with clause-wide carve-outs ordered by address, each for every file", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const forOf = createClauseAddress("CD-15#for-of");
    assert(forOf.outcome === "ok");
    const file = createRepoPath("src/factory.ts");
    assert(file.outcome === "ok");
    const records = [
      createClauseWide({ clause: forOf.value }),
      createClauseWide({ clause: classSyntax.value }),
      createAuthorisedLocation({ file: file.value, clause: forOf.value }),
    ];

    const blocks = mapRecordsToOffBlocks({
      records,
      rules: [
        { address: classSyntax.value, ruleId: "hone/no-class-authoring" },
        { address: forOf.value, ruleId: "loops/no-for-of" },
      ],
    });

    expect(blocks).toEqual([
      {
        category: "file-records",
        label: "CD-15#for-of",
        ruleIds: ["loops/no-for-of"],
        scope: { kind: "files", files: ["src/factory.ts"] },
      },
      {
        category: "clause-wide-carve-out",
        label: "CD-14#class-syntax",
        ruleIds: ["hone/no-class-authoring"],
        scope: { kind: "every-file" },
      },
      {
        category: "clause-wide-carve-out",
        label: "CD-15#for-of",
        ruleIds: ["loops/no-for-of"],
        scope: { kind: "every-file" },
      },
    ]);
  });

  it("counts an authorised location and a file carve-out as file records", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const located = createRepoPath("src/located.ts");
    assert(located.outcome === "ok");
    const carved = createRepoPath("src/carved.ts");
    assert(carved.outcome === "ok");
    const records = [
      createAuthorisedLocation({ file: located.value, clause: classSyntax.value }),
      {
        kind: "file-carve-out",
        file: carved.value,
        clause: classSyntax.value,
        mechanism: "eslint",
        reason: "inherited debt",
      } satisfies ExceptionRecord,
    ];

    const blocks = mapRecordsToOffBlocks({
      records,
      rules: [{ address: classSyntax.value, ruleId: "hone/no-class-authoring" }],
    });

    expect(blocks).toEqual([
      {
        category: "file-records",
        label: "CD-14#class-syntax",
        ruleIds: ["hone/no-class-authoring"],
        scope: { kind: "files", files: ["src/carved.ts", "src/located.ts"] },
      },
    ]);
  });
});
