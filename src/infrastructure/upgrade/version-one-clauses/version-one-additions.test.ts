import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { ruleSetNameSchema } from "../../hone-config-file/identifiers.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readVersionOneAdditions } from "./version-one-additions.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/install" });

describe("readVersionOneAdditions", () => {
  it("gives the record formats, the named checks and the checks held for review that the version 1 names hold", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value:
          '{ "version": 1, "clauses": [{ "clause": "CD-44#parameter-reassignment", "sight": { "kind": "one-symptom", "symptom": "rebinding" }, "checks": ["rebinding#parameter-reassignment"], "anchor": { "kind": "file" } }, { "clause": "CD-9#result-failures", "sight": { "kind": "one-symptom", "symptom": "loop-keyword" }, "checks": [] }], "recordKinds": { "debt": "file-carve-out" } }',
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const additions = readVersionOneAdditions({
      fileText,
      path: PATH,
      ruleSetRoot: installRoot.value,
      installRoot: installRoot.value,
      ruleSet: "hone",
    });

    assert(additions.outcome === "ok");
    const { findFaults, findFormRepeats, ...listed } = additions.value;
    const formRepeats = findFormRepeats();

    expect(listed).toEqual({
      formatsOfToday: { debt: "file-carve-out" },
      namedChecks: ["rebinding#parameter-reassignment"],
      reviewOnlyChecks: ["loop-keyword#result-failures"],
    });
    expect(findFaults).toBeTypeOf("function");
    expect(formRepeats).toEqual([]);
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({
      path: "/install/src/infrastructure/upgrade/version-one-names/version-one-names.json",
    });
  });

  it("finds a symptom a piece's form names that the catalogue does not hold", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot("/repo/team-rules");
    assert(ruleSetRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value:
            '{ "version": 1, "clauses": [{ "clause": "team/TM-1#reassigned", "sight": "piece-forms", "checks": ["rebinding#reassigned"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value:
            '{"version":2,"anchor":{"kind":"file"},"settings":{},"forms":{"a-let":{"symptom":"rebinding","check":"reassigned"}}}',
        }),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const additions = readVersionOneAdditions({
      fileText,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
      ruleSet: { name: ruleSetNameSchema.parse("team") },
    });
    assert(additions.outcome === "ok");

    const whenHeld = additions.value.findFaults({ symptoms: [{ name: "rebinding" }], recipes: [] });
    const whenUnheld = additions.value.findFaults({ symptoms: [], recipes: [] });

    expect({ whenHeld, whenUnheld }).toEqual({
      whenHeld: [],
      whenUnheld: [{ kind: "name-unheld", listing: "clauses", name: "rebinding" }],
    });
    expect(fileText.read).toHaveBeenLastCalledWith({
      path: "/repo/team-rules/engines/walker/rebinding/reassigned/piece.json",
    });
  });

  it("fails file-malformed at the team's version 1 names when they are malformed", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot("/repo/team-rules");
    assert(ruleSetRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: '{ "version": 1, "clauses": [] }' }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const additions = readVersionOneAdditions({
      fileText,
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
      ruleSet: { name: ruleSetNameSchema.parse("team") },
    });

    expect(additions).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/repo/team-rules/rules/version-one-names.json",
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "field-refused", path: ["recordKinds"], refusal: { kind: "missing" } }],
        },
      },
    });
  });

  it("fails when a clause that claims its piece's forms has no piece", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValue("absent"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value:
          '{ "version": 1, "clauses": [{ "clause": "CD-27#test-body-logic", "sight": "piece-forms", "checks": ["rebinding#test-body"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const additions = readVersionOneAdditions({
      fileText,
      path: PATH,
      ruleSetRoot: installRoot.value,
      installRoot: installRoot.value,
      ruleSet: "hone",
    });

    expect(additions).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: "/install/src/infrastructure/upgrade/version-one-names/version-one-names.json",
        fault: {
          kind: "clause-without-forms",
          clause: { ruleSet: "hone", discipline: "CD-27", clause: "test-body-logic" },
        },
      },
    });
  });
});
