import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { mapTextToCheckNames } from "../../../domain/language-layer/check-address-text.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readCheckForms, readInstalledNames, readPieceSights } from "./installed-pieces.ts";

const INSTALL_ROOT = "/install";

const TEAM_ROOT = "/repo/team-rules";

const TEAM_PIECE_JSON = "/repo/team-rules/engines/walker/rebinding/test-body/piece.json";

const BRANCH_PIECE_JSON =
  "/install/src/infrastructure/engines/walker/branch-in-a-test/test-body/piece.json";

const BRANCH_EXAMPLES_JSON =
  "/install/src/infrastructure/engines/walker/branch-in-a-test/test-body/test-body.examples.json";

const BRANCH_PIECE_FOLDER = "/install/src/infrastructure/engines/walker/branch-in-a-test/test-body";

const REBINDING_PIECE_JSON =
  "/install/src/infrastructure/engines/walker/rebinding/test-body/piece.json";

const TWO_FORM_PIECE =
  '{"version":2,"anchor":{"kind":"file"},"settings":{},"forms":{"a-let":{"symptom":"rebinding","check":"test-body"},"branching-with-if":{"symptom":"branch-in-a-test","check":"test-body"}}}';

const ASSERTION_PIECE_JSON =
  "/install/src/infrastructure/engines/walker/call-inside-an-assertion/test-body/piece.json";

const TEST_BODY_ASSERTION_PIECE =
  '{"version":2,"implementation":{"symptom":"branch-in-a-test","check":"test-body"},"examples":"with-implementation"}';

const FORMLESS_PIECE = '{"version":2,"anchor":{"kind":"file"},"settings":{}}';

const POINTED_FORM_PIECE =
  '{"version":2,"anchor":{"kind":"file"},"settings":{},"forms":{"branching-with-if":{"symptom":"branch-in-a-test","check":"test-body"},"a-call-passed-to-expect":{"symptom":"call-inside-an-assertion","check":"test-body"}}}';

describe("readPieceSights", () => {
  it("reads a team clause's forms from the piece under the team's engines folder", () => {
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "ok",
        value:
          '{"version":2,"anchor":{"kind":"file"},"settings":{},"forms":{"a-let":{"symptom":"rebinding","check":"test-body"}}}',
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const sights = readPieceSights({
      installRoot: installRoot.value,
      ruleSetRoot: ruleSetRoot.value,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      fileText,
      names: {
        clauses: [],
        claimsPieceForms: [testBodyLogic.value],
        namedClauses: createMemberClauseIndex({
          members: [
            {
              clause: testBodyLogic.value,
              kind: "mechanical",
              anchor: { kind: "file" },
              checks: [{ name: "test-body", symptom: { name: "rebinding" } }],
            },
          ],
        }),
      },
    });

    expect(sights).toEqual({
      outcome: "ok",
      value: [
        {
          clause: testBodyLogic.value,
          sight: {
            kind: "symptom-by-form",
            forms: [{ form: "a-let", symptom: "rebinding" }],
          },
        },
      ],
    });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: TEAM_PIECE_JSON });
  });

  it("refuses a form that refers to an unregistered check", () => {
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(BRANCH_PIECE_JSON)
        .mockReturnValueOnce(BRANCH_EXAMPLES_JSON)
        .mockReturnValueOnce(BRANCH_PIECE_FOLDER)
        .mockReturnValueOnce(
          "/install/src/infrastructure/engines/walker/branch-in-a-test/unknown/piece.json",
        ),
    };
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValueOnce("present")
        .mockReturnValueOnce("absent"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value:
          '{"version":2,"anchor":{"kind":"file"},"settings":{},"forms":{"branching-with-if":{"symptom":"branch-in-a-test","check":"unknown"}}}',
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const sights = readPieceSights({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      path,
      fileText,
      names: {
        clauses: [],
        claimsPieceForms: [testBodyLogic.value],
        namedClauses: createMemberClauseIndex({
          members: [
            {
              clause: testBodyLogic.value,
              kind: "mechanical",
              anchor: { kind: "file" },
              checks: [{ name: "test-body", symptom: { name: "branch-in-a-test" } }],
            },
          ],
        }),
      },
    });

    expect(sights).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: BRANCH_PIECE_JSON,
        detail: {
          kind: "form-check-unregistered",
          form: "branching-with-if",
          check: "branch-in-a-test#unknown",
        },
      },
    });
  });

  it("refuses a clause that claims its piece's forms when the piece declares none", () => {
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(BRANCH_PIECE_JSON)
        .mockReturnValueOnce(BRANCH_EXAMPLES_JSON)
        .mockReturnValueOnce(BRANCH_PIECE_FOLDER)
        .mockReturnValueOnce("/install/version-two-names.json"),
    };
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: FORMLESS_PIECE }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const sights = readPieceSights({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      path,
      fileText,
      names: {
        clauses: [],
        claimsPieceForms: [testBodyLogic.value],
        namedClauses: createMemberClauseIndex({
          members: [
            {
              clause: testBodyLogic.value,
              kind: "mechanical",
              anchor: { kind: "file" },
              checks: [{ name: "test-body", symptom: { name: "branch-in-a-test" } }],
            },
          ],
        }),
      },
    });

    expect(sights).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: "/install/version-two-names.json",
        fault: { kind: "clause-without-forms", clause: testBodyLogic.value },
      },
    });
  });

  it("accepts a form whose check points at this piece and leaves it out of the clause's forms", () => {
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(BRANCH_PIECE_JSON)
        .mockReturnValueOnce(BRANCH_EXAMPLES_JSON)
        .mockReturnValueOnce(BRANCH_PIECE_FOLDER)
        .mockReturnValueOnce(ASSERTION_PIECE_JSON)
        .mockReturnValueOnce(BRANCH_PIECE_JSON)
        .mockReturnValueOnce(BRANCH_EXAMPLES_JSON)
        .mockReturnValueOnce(BRANCH_PIECE_FOLDER),
    };
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: POINTED_FORM_PIECE })
        .mockReturnValueOnce({ outcome: "ok", value: TEST_BODY_ASSERTION_PIECE })
        .mockReturnValueOnce({ outcome: "ok", value: POINTED_FORM_PIECE }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const sights = readPieceSights({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      path,
      fileText,
      names: {
        clauses: [],
        claimsPieceForms: [testBodyLogic.value],
        namedClauses: createMemberClauseIndex({
          members: [
            {
              clause: testBodyLogic.value,
              kind: "mechanical",
              anchor: { kind: "file" },
              checks: [{ name: "test-body", symptom: { name: "branch-in-a-test" } }],
            },
          ],
        }),
      },
    });

    expect(sights).toEqual({
      outcome: "ok",
      value: [
        {
          clause: testBodyLogic.value,
          sight: {
            kind: "symptom-by-form",
            forms: [{ form: "branching-with-if", symptom: "branch-in-a-test" }],
          },
        },
      ],
    });
  });

  it("refuses a form whose check points at another piece", () => {
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(BRANCH_PIECE_JSON)
        .mockReturnValueOnce(BRANCH_EXAMPLES_JSON)
        .mockReturnValueOnce(BRANCH_PIECE_FOLDER)
        .mockReturnValueOnce(ASSERTION_PIECE_JSON)
        .mockReturnValueOnce(REBINDING_PIECE_JSON)
        .mockReturnValueOnce(BRANCH_EXAMPLES_JSON)
        .mockReturnValueOnce(BRANCH_PIECE_FOLDER),
    };
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: POINTED_FORM_PIECE })
        .mockReturnValueOnce({
          outcome: "ok",
          value: '{"version":2,"implementation":{"symptom":"rebinding","check":"test-body"}}',
        })
        .mockReturnValueOnce({ outcome: "ok", value: FORMLESS_PIECE }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const sights = readPieceSights({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      path,
      fileText,
      names: {
        clauses: [],
        claimsPieceForms: [testBodyLogic.value],
        namedClauses: createMemberClauseIndex({
          members: [
            {
              clause: testBodyLogic.value,
              kind: "mechanical",
              anchor: { kind: "file" },
              checks: [{ name: "test-body", symptom: { name: "branch-in-a-test" } }],
            },
          ],
        }),
      },
    });

    expect(sights).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: BRANCH_PIECE_JSON,
        detail: {
          kind: "form-check-unregistered",
          form: "a-call-passed-to-expect",
          check: "call-inside-an-assertion#test-body",
        },
      },
    });
  });

  it("reads the legacy clause's form names from the named walker piece", () => {
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(REBINDING_PIECE_JSON)
        .mockReturnValueOnce(BRANCH_PIECE_JSON)
        .mockReturnValueOnce(BRANCH_EXAMPLES_JSON)
        .mockReturnValueOnce(BRANCH_PIECE_FOLDER),
    };
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("absent")
        .mockReturnValueOnce("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value: TWO_FORM_PIECE,
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const sights = readPieceSights({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      path,
      fileText,
      names: {
        clauses: [],
        claimsPieceForms: [testBodyLogic.value],
        namedClauses: createMemberClauseIndex({
          members: [
            {
              clause: testBodyLogic.value,
              kind: "mechanical",
              anchor: { kind: "file" },
              checks: [
                { name: "test-body", symptom: { name: "rebinding" } },
                { name: "test-body", symptom: { name: "branch-in-a-test" } },
              ],
            },
          ],
        }),
      },
    });

    expect(sights).toEqual({
      outcome: "ok",
      value: [
        {
          clause: testBodyLogic.value,
          sight: {
            kind: "symptom-by-form",
            forms: [
              { form: "a-let", symptom: "rebinding" },
              { form: "branching-with-if", symptom: "branch-in-a-test" },
            ],
          },
        },
      ],
    });
  });
  it("names the team's own version 1 names when a team clause's piece declares no forms", () => {
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: FORMLESS_PIECE }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const sights = readPieceSights({
      installRoot: installRoot.value,
      ruleSetRoot: ruleSetRoot.value,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      fileText,
      names: {
        clauses: [],
        claimsPieceForms: [testBodyLogic.value],
        namedClauses: createMemberClauseIndex({
          members: [
            {
              clause: testBodyLogic.value,
              kind: "mechanical",
              anchor: { kind: "file" },
              checks: [{ name: "test-body", symptom: { name: "rebinding" } }],
            },
          ],
        }),
      },
    });

    expect(sights).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: "/repo/team-rules/rules/version-one-names.json",
        fault: { kind: "clause-without-forms", clause: testBodyLogic.value },
      },
    });
  });
});

describe("readCheckForms", () => {
  it("reads a team check's forms from the piece under the team's engines folder", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const check = mapTextToCheckNames({ text: "rebinding#test-body" });
    assert(check !== undefined);
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: TWO_FORM_PIECE }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const forms = readCheckForms({
      installRoot: installRoot.value,
      ruleSetRoot: ruleSetRoot.value,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      fileText,
      check,
    });

    expect(forms).toEqual({ outcome: "ok", value: ["a-let"] });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: TEAM_PIECE_JSON });
  });

  it("gives a check the forms its own piece names it for, with no version 1 clause", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const check = mapTextToCheckNames({ text: "rebinding#test-body" });
    assert(check !== undefined);
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(REBINDING_PIECE_JSON)
        .mockReturnValueOnce(
          "/install/src/infrastructure/engines/walker/rebinding/test-body/test-body.examples.json",
        )
        .mockReturnValueOnce("/install/src/infrastructure/engines/walker/rebinding/test-body"),
    };
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value: TWO_FORM_PIECE,
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const forms = readCheckForms({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      path,
      fileText,
      check,
    });

    expect(forms).toEqual({ outcome: "ok", value: ["a-let"] });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: REBINDING_PIECE_JSON });
  });

  it("gives a pointed check with no version 1 clause the forms naming it in the piece it points at", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const check = mapTextToCheckNames({ text: "call-inside-an-assertion#test-body" });
    assert(check !== undefined);
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(ASSERTION_PIECE_JSON)
        .mockReturnValueOnce(BRANCH_PIECE_JSON)
        .mockReturnValueOnce(BRANCH_EXAMPLES_JSON)
        .mockReturnValueOnce(BRANCH_PIECE_FOLDER),
    };
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: TEST_BODY_ASSERTION_PIECE })
        .mockReturnValueOnce({ outcome: "ok", value: POINTED_FORM_PIECE }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const forms = readCheckForms({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      path,
      fileText,
      check,
    });

    const reads = vi.mocked(fileText.read).mock.calls;

    expect(forms).toEqual({ outcome: "ok", value: ["a-call-passed-to-expect"] });
    expect(reads).toEqual([[{ path: ASSERTION_PIECE_JSON }], [{ path: BRANCH_PIECE_JSON }]]);
  });

  it("fails as the check's walker piece fails to read", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const check = mapTextToCheckNames({ text: "rebinding#test-body" });
    assert(check !== undefined);
    const path = {
      join: vi.fn<PathPort["join"]>().mockReturnValueOnce(REBINDING_PIECE_JSON),
    };
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({ outcome: "ok", value: "{" }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const forms = readCheckForms({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      path,
      fileText,
      check,
    });

    expect(forms).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: REBINDING_PIECE_JSON,
        detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
      },
    });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: REBINDING_PIECE_JSON });
  });

  it("gives a check with no walker piece no forms", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const check = mapTextToCheckNames({ text: "rebinding#test-body" });
    assert(check !== undefined);
    const path = {
      join: vi.fn<PathPort["join"]>().mockReturnValueOnce(REBINDING_PIECE_JSON),
    };
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      read: vi.fn<FileTextPort["read"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const forms = readCheckForms({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      path,
      fileText,
      check,
    });

    expect(forms).toEqual({ outcome: "ok", value: [] });
    expect(fileText.exists).toHaveBeenCalledExactlyOnceWith({ path: REBINDING_PIECE_JSON });
  });
});

describe("readInstalledNames", () => {
  it("fails file-malformed at the names path when the names hold a team's clause", () => {
    const consoleCalls = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleCalls.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const namesPath =
      "/install/src/infrastructure/upgrade/version-one-names/version-one-names.json";
    const path = { join: vi.fn<PathPort["join"]>().mockReturnValueOnce(namesPath) };
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value:
          '{ "version": 1, "clauses": [{ "clause": "acme/ACME-1#console-calls", "sight": { "kind": "one-symptom", "symptom": "direct-console" }, "checks": ["direct-console#console-calls"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const names = readInstalledNames({ fileText, path, installRoot: installRoot.value });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: namesPath,
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "clause-of-another-rule-set", clause: consoleCalls.value }],
        },
      },
    });
  });
});
