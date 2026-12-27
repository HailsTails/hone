import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readVersionOneClauses } from "./read-version-one-clauses.ts";

describe("readVersionOneClauses", () => {
  it.each([
    {
      name: "reads a one-symptom clause's symptom and the checks version 1 names for it",
      address: "CD-44#parameter-reassignment",
      namesText: `{ "version": 1, "recordKinds": {}, "clauses": [{ "clause": "CD-44#parameter-reassignment", "sight": { "kind": "one-symptom", "symptom": "rebinding" }, "checks": ["rebinding#parameters"], "anchor": { "kind": "file" } }] }`,
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
      checks: [{ name: "parameters", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } }],
    },
    {
      name: "reads a by-form clause's symptom for each form and every check it names",
      address: "CD-27#test-body-logic",
      namesText: `{ "version": 1, "recordKinds": {}, "clauses": [{ "clause": "CD-27#test-body-logic", "sight": { "kind": "symptom-by-form", "forms": [{ "form": "a-let", "symptom": "rebinding" }] }, "checks": ["rebinding#test-body", "loop-keyword#test-body"], "anchor": { "kind": "file" } }] }`,
      sight: {
        kind: "symptom-by-form",
        forms: [{ form: "a-let", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } }],
      },
      checks: [
        { name: "test-body", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
        { name: "test-body", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
      ],
    },
    {
      name: "reads a method clause as seeing no symptom",
      address: "CD-9#result-failures",
      namesText: `{ "version": 1, "recordKinds": {}, "clauses": [{ "clause": "CD-9#result-failures", "sight": { "kind": "method", "recipe": "result-union", "outcomeSeenBy": ["rebinding"] }, "checks": [] }] }`,
      sight: { kind: "sees-no-symptom" },
      checks: [],
    },
    {
      name: "reads a clause outside the cases as seeing no symptom",
      address: "CD-32#pii-redaction",
      namesText: `{ "version": 1, "recordKinds": {}, "clauses": [{ "clause": "CD-32#pii-redaction", "sight": { "kind": "outside-the-cases" }, "checks": [], "review": "a reviewer reads it" }] }`,
      sight: { kind: "sees-no-symptom" },
      checks: [],
    },
  ] as const)("$name", ({ address, namesText, sight, checks }) => {
    const installRoot = createAbsoluteRoot("/install");
    const clause = createClauseAddress(address);
    assert(installRoot.outcome === "ok");
    assert(clause.outcome === "ok");
    const fileText: Pick<FileTextPort, "exists" | "read"> = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: namesText }),
    };
    const versionOneClauses = createMemberClauseIndex({
      members: [{ clause: clause.value, sight, checks }],
    });

    const clauses = readVersionOneClauses({
      fileText,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      ruleSetRoot: installRoot.value,
      installRoot: installRoot.value,
      ruleSet: TOOL_RULE_SET,
    });

    expect(clauses).toEqual({
      outcome: "ok",
      value: versionOneClauses,
    });
  });

  it("owns a team rule set's symptoms and checks by that rule set, read from its rules folder", () => {
    const installRoot = createAbsoluteRoot("/install");
    const ruleSetRoot = createAbsoluteRoot("/repo/team");
    const team = createRuleSetName("team");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(installRoot.outcome === "ok");
    assert(ruleSetRoot.outcome === "ok");
    assert(team.outcome === "ok");
    assert(noTmpFiles.outcome === "ok");
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value: `{ "version": 1, "recordKinds": {}, "clauses": [{ "clause": "team/TM-1#no-tmp-files", "sight": { "kind": "one-symptom", "symptom": "tmp-file" }, "checks": ["tmp-file#writes"], "anchor": { "kind": "file" } }] }`,
    });
    const versionOneClauses = createMemberClauseIndex({
      members: [
        {
          clause: noTmpFiles.value,
          sight: {
            kind: "one-symptom",
            symptom: { ruleSet: { name: team.value }, name: "tmp-file" },
          },
          checks: [
            { name: "writes", symptom: { ruleSet: { name: team.value }, name: "tmp-file" } },
          ],
        },
      ],
    });

    const clauses = readVersionOneClauses({
      fileText: { exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"), read },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
      ruleSet: { name: team.value },
    });

    expect({ clauses, read: read.mock.calls }).toEqual({
      clauses: {
        outcome: "ok",
        value: versionOneClauses,
      },
      read: [[{ path: "/repo/team/rules/version-one-names.json" }]],
    });
  });

  it("reads a team's piece-forms clause from the walker piece in the team's engines folder", () => {
    const installRoot = createAbsoluteRoot("/install");
    const ruleSetRoot = createAbsoluteRoot("/repo/team");
    const team = createRuleSetName("team");
    const reassigned = createClauseAddress("team/TM-1#reassigned");
    assert(installRoot.outcome === "ok");
    assert(ruleSetRoot.outcome === "ok");
    assert(team.outcome === "ok");
    assert(reassigned.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: `{ "version": 1, "recordKinds": {}, "clauses": [{ "clause": "team/TM-1#reassigned", "sight": "piece-forms", "checks": ["rebinding#reassigned"], "anchor": { "kind": "file" } }] }`,
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value:
          '{"version":2,"anchor":{"kind":"file"},"settings":{},"forms":{"a-let":{"symptom":"rebinding","check":"reassigned"}}}',
      });
    const rebinding = { ruleSet: { name: team.value }, name: "rebinding" };
    const versionOneClauses = createMemberClauseIndex({
      members: [
        {
          clause: reassigned.value,
          sight: { kind: "symptom-by-form", forms: [{ form: "a-let", symptom: rebinding }] },
          checks: [{ name: "reassigned", symptom: rebinding }],
        },
      ],
    });

    const clauses = readVersionOneClauses({
      fileText: { exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"), read },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
      ruleSet: { name: team.value },
    });

    expect({ clauses, read: read.mock.calls }).toEqual({
      clauses: { outcome: "ok", value: versionOneClauses },
      read: [
        [{ path: "/repo/team/rules/version-one-names.json" }],
        [{ path: "/repo/team/engines/walker/rebinding/reassigned/piece.json" }],
      ],
    });
  });

  it("reads no clause where the rule set holds no version 1 names", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const noClauses = createMemberClauseIndex({ members: [] });

    const clauses = readVersionOneClauses({
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi.fn<FileTextPort["read"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      ruleSetRoot: installRoot.value,
      installRoot: installRoot.value,
      ruleSet: TOOL_RULE_SET,
    });

    expect(clauses).toEqual({ outcome: "ok", value: noClauses });
  });

  it("fails as malformed on a names file that does not parse", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");

    const clauses = readVersionOneClauses({
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "ok",
          value: '{ "version": 1, "clauses": "none", "recordKinds": {} }',
        }),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      ruleSetRoot: installRoot.value,
      installRoot: installRoot.value,
      ruleSet: TOOL_RULE_SET,
    });

    expect(clauses).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/install/src/infrastructure/upgrade/version-one-names/version-one-names.json",
        detail: {
          kind: "version-one-names",
          faults: [
            {
              kind: "field-refused",
              path: ["clauses"],
              refusal: { kind: "wrong-type", type: "array" },
            },
          ],
        },
      },
    });
  });
});
