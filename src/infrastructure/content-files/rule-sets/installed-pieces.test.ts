import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { readPieceSights, readInstalledNames } from "./installed-pieces.ts";

const INSTALL_ROOT = "/install";

const BRANCH_PIECE_JSON =
  "/install/src/infrastructure/engines/walker/branch-in-a-test/test-body/piece.json";

const BRANCH_EXAMPLES_JSON =
  "/install/src/infrastructure/engines/walker/branch-in-a-test/test-body/test-body.examples.json";

const BRANCH_PIECE_FOLDER = "/install/src/infrastructure/engines/walker/branch-in-a-test/test-body";

const REBINDING_PIECE_JSON =
  "/install/src/infrastructure/engines/walker/rebinding/test-body/piece.json";

const NAMES_PATH = "/install/src/infrastructure/disciplines-file/version-one-names.json";

const UNREGISTERED_CHECK_PIECE =
  '{"version":2,"anchor":{"kind":"file"},"settings":{},"forms":{"branching-with-if":{"symptom":"branch-in-a-test","check":"unknown"}}}';

const TWO_FORM_PIECE =
  '{"version":2,"anchor":{"kind":"file"},"settings":{},"forms":{"a-let":{"symptom":"rebinding","check":"test-body"},"branching-with-if":{"symptom":"branch-in-a-test","check":"test-body"}}}';

const ASSERTION_PIECE_JSON =
  "/install/src/infrastructure/engines/walker/call-inside-an-assertion/test-body/piece.json";

const TEST_BODY_ASSERTION_PIECE =
  '{"version":2,"implementation":{"symptom":"branch-in-a-test","check":"test-body"},"examples":"with-implementation"}';

const POINTED_FORM_PIECE =
  '{"version":2,"anchor":{"kind":"file"},"settings":{},"forms":{"branching-with-if":{"symptom":"branch-in-a-test","check":"test-body"},"a-call-passed-to-expect":{"symptom":"call-inside-an-assertion","check":"test-body"}}}';

describe("readPieceSights", () => {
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
        value: UNREGISTERED_CHECK_PIECE,
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const sights = readPieceSights({
      installRoot: installRoot.value,
      path,
      fileText,
      names: {
        clauses: [],
        claimsPieceForms: [testBodyLogic.value],
        namedClauses: [
          {
            clause: testBodyLogic.value,
            kind: "mechanical",
            anchor: { kind: "file" },
            checks: [{ name: "test-body", symptom: { name: "branch-in-a-test" } }],
          },
        ],
      },
    });

    expect(sights).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: BRANCH_PIECE_JSON,
        detail: "form branching-with-if names unregistered check branch-in-a-test#unknown",
      },
    });
  });

  it("accepts a form whose check points at this piece, leaves it out of the clause's forms, and gives it to that check", () => {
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

    const clauses = readPieceSights({
      installRoot: installRoot.value,
      path,
      fileText,
      names: {
        clauses: [],
        claimsPieceForms: [testBodyLogic.value],
        namedClauses: [
          {
            clause: testBodyLogic.value,
            kind: "mechanical",
            anchor: { kind: "file" },
            checks: [{ name: "test-body", symptom: { name: "branch-in-a-test" } }],
          },
        ],
      },
    });

    expect(clauses).toEqual({
      outcome: "ok",
      value: {
        clauses: [
          {
            clause: testBodyLogic.value,
            sight: {
              kind: "symptom-by-form",
              forms: [{ form: "branching-with-if", symptom: "branch-in-a-test" }],
            },
          },
        ],
        checkForms: new Map([
          ["branch-in-a-test#test-body", ["branching-with-if"]],
          ["call-inside-an-assertion#test-body", ["a-call-passed-to-expect"]],
        ]),
      },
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
        .mockReturnValueOnce({
          outcome: "ok",
          value: '{"version":2,"anchor":{"kind":"file"},"settings":{}}',
        }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const clauses = readPieceSights({
      installRoot: installRoot.value,
      path,
      fileText,
      names: {
        clauses: [],
        claimsPieceForms: [testBodyLogic.value],
        namedClauses: [
          {
            clause: testBodyLogic.value,
            kind: "mechanical",
            anchor: { kind: "file" },
            checks: [{ name: "test-body", symptom: { name: "branch-in-a-test" } }],
          },
        ],
      },
    });

    expect(clauses).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: BRANCH_PIECE_JSON,
        detail:
          "form a-call-passed-to-expect names unregistered check call-inside-an-assertion#test-body",
      },
    });
  });

  it("reads the legacy clause's form names from the named walker piece, and gives each check its forms", () => {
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
      path,
      fileText,
      names: {
        clauses: [],
        claimsPieceForms: [testBodyLogic.value],
        namedClauses: [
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
      },
    });

    expect(sights).toEqual({
      outcome: "ok",
      value: {
        clauses: [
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
        checkForms: new Map([
          ["rebinding#test-body", ["a-let"]],
          ["branch-in-a-test#test-body", ["branching-with-if"]],
        ]),
      },
    });
  });
});

describe("readInstalledNames", () => {
  it("fails file-malformed at the names path when the names hold a team's clause", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const path = { join: vi.fn<PathPort["join"]>().mockReturnValueOnce(NAMES_PATH) };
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
        path: NAMES_PATH,
        detail: "✖ acme/ACME-1#console-calls is not a clause of this rule set",
      },
    });
  });
});
