import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { mapTextToCheckNames } from "../../../domain/language-layer/check-address-text.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readCheckForms } from "./installed-pieces.ts";

const INSTALL_ROOT = "/install";

const REBINDING_PIECE_JSON =
  "/install/src/infrastructure/engines/walker/rebinding/test-body/piece.json";

const TWO_FORM_PIECE =
  '{"version":2,"anchor":{"kind":"file"},"settings":{},"forms":{"a-let":{"symptom":"rebinding","check":"test-body"},"branching-with-if":{"symptom":"branch-in-a-test","check":"test-body"}}}';

describe("readCheckForms", () => {
  it("reads a team check's forms from the piece under the team's engines folder", () => {
    const teamRoot = "/repo/team-rules";
    const teamPieceJson = "/repo/team-rules/engines/walker/rebinding/test-body/piece.json";
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(teamRoot);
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
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: teamPieceJson });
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
    const branchPieceJson =
      "/install/src/infrastructure/engines/walker/branch-in-a-test/test-body/piece.json";
    const branchExamplesJson =
      "/install/src/infrastructure/engines/walker/branch-in-a-test/test-body/test-body.examples.json";
    const branchPieceFolder =
      "/install/src/infrastructure/engines/walker/branch-in-a-test/test-body";
    const assertionPieceJson =
      "/install/src/infrastructure/engines/walker/call-inside-an-assertion/test-body/piece.json";
    const testBodyAssertionPiece =
      '{"version":2,"implementation":{"symptom":"branch-in-a-test","check":"test-body"},"examples":"with-implementation"}';
    const pointedFormPiece =
      '{"version":2,"anchor":{"kind":"file"},"settings":{},"forms":{"branching-with-if":{"symptom":"branch-in-a-test","check":"test-body"},"a-call-passed-to-expect":{"symptom":"call-inside-an-assertion","check":"test-body"}}}';
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const check = mapTextToCheckNames({ text: "call-inside-an-assertion#test-body" });
    assert(check !== undefined);
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(assertionPieceJson)
        .mockReturnValueOnce(branchPieceJson)
        .mockReturnValueOnce(branchExamplesJson)
        .mockReturnValueOnce(branchPieceFolder),
    };
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: testBodyAssertionPiece })
        .mockReturnValueOnce({ outcome: "ok", value: pointedFormPiece }),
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
    expect(reads).toEqual([[{ path: assertionPieceJson }], [{ path: branchPieceJson }]]);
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
