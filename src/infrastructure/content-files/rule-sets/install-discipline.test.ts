import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createDisciplineId } from "../../../domain/rule-set/create-discipline-id.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readInstallDiscipline } from "./install-discipline.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/install" });

const INSTALL_ROOT = "/install";

const NAMES_PATH = "/install/src/infrastructure/disciplines-file/version-one-names.json";

const AUDIT_PIECE_PATH =
  "/install/src/infrastructure/engines/walker/authored-class-or-this/class-keyword/piece.json";

const SHARED_CASES_PATH =
  "/install/src/infrastructure/content-files/rule-sets/check-examples/authored-class-or-this/class-keyword.examples.json";

const NAMES_TEXT = `{
  "version": 1,
  "clauses": [
    { "clause": "CD-14#class-syntax", "sight": { "kind": "one-symptom", "symptom": "authored-class-or-this" }, "checks": ["authored-class-or-this#class-keyword"], "anchor": { "kind": "keyword", "keyword": "class" } },
    { "clause": "CD-14#class-intent", "sight": { "kind": "outside-the-cases" }, "checks": [] },
    { "clause": "CD-15#loops", "sight": { "kind": "one-symptom", "symptom": "loop-keyword" }, "checks": ["loop-keyword#loop-statement"], "anchor": { "kind": "file" } }
  ],
  "recordKinds": {}
}`;

const AUDIT_PIECE_TEXT =
  '{ "version": 2, "anchor": { "kind": "keyword", "keyword": "class" }, "settings": { "module": "class-syntax.ts" } }';

const ESLINT_PIECE_TEXT =
  '{ "version": 2, "anchor": { "kind": "keyword", "keyword": "class" }, "settings": { "rule": "no-class" } }';

const CASES_TEXT = `{
  "flag": [{ "name": "a class", "fileName": "src/a.ts", "source": "class A {}\\n", "expectedLines": [1] }],
  "allow": [{ "name": "plain", "fileName": "src/b.ts", "source": "b;\\n", "expectedLines": [] }]
}`;

const createFileText = (request: {
  readonly exists: FileTextPort["exists"];
  readonly read: FileTextPort["read"];
}): FileTextPort => ({
  exists: request.exists,
  read: request.read,
  write: vi.fn<FileTextPort["write"]>(),
});

describe("readInstallDiscipline", () => {
  it("holds nothing, probing no piece, when the names map names no clause of the discipline", () => {
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const namesWithoutClassSyntax = `{
  "version": 1,
  "clauses": [{ "clause": "CD-15#loops", "sight": { "kind": "one-symptom", "symptom": "loop-keyword" }, "checks": ["loop-keyword#loop-statement"], "anchor": { "kind": "file" } }],
  "recordKinds": {}
}`;
    const exists = vi.fn<FileTextPort["exists"]>();
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: namesWithoutClassSyntax });

    const installDiscipline = readInstallDiscipline({
      fileText: createFileText({ exists, read }),
      path: PATH,
      installRoot: installRoot.value,
      discipline: classDiscipline.value,
    });

    expect(installDiscipline).toEqual({
      outcome: "ok",
      value: { held: "absent" },
    });
    expect(exists).not.toHaveBeenCalled();
  });

  it("assembles a mechanical clause from the names map, its pieces, and their shared cases", () => {
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: NAMES_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: AUDIT_PIECE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: ESLINT_PIECE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: CASES_TEXT });

    const discipline = readInstallDiscipline({
      fileText: createFileText({ exists, read }),
      path: PATH,
      installRoot: installRoot.value,
      discipline: classDiscipline.value,
    });

    expect(discipline).toEqual({
      outcome: "ok",
      value: {
        held: "present",
        file: {
          version: 1,
          id: "CD-14",
          clauses: [
            {
              kind: "mechanical",
              id: "class-syntax",
              mechanisms: ["walker", "eslint"],
              anchor: { kind: "keyword", keyword: "class" },
              exceptions: "allowed",
              cases: {
                flag: [
                  {
                    name: "a class",
                    fileName: "src/a.ts",
                    source: "class A {}\n",
                    expectedLines: [1],
                  },
                ],
                allow: [{ name: "plain", fileName: "src/b.ts", source: "b;\n", expectedLines: [] }],
              },
            },
            { kind: "judgement", id: "class-intent", enforcedBy: "review" },
          ],
        },
      },
    });
  });

  it("reads the names map, each piece that runs the clause, and their shared cases", () => {
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const eslintPiecePath =
      "/install/src/infrastructure/engines/eslint/authored-class-or-this/class-keyword/piece.json";
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: NAMES_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: AUDIT_PIECE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: ESLINT_PIECE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: CASES_TEXT });

    readInstallDiscipline({
      fileText: createFileText({ exists, read }),
      path: PATH,
      installRoot: installRoot.value,
      discipline: classDiscipline.value,
    });

    expect(exists).not.toHaveBeenCalledWith({
      path: "/install/src/infrastructure/engines/oxlint/authored-class-or-this/class-keyword/piece.json",
    });
    expect(read.mock.calls).toEqual([
      [{ path: NAMES_PATH }],
      [{ path: AUDIT_PIECE_PATH }],
      [{ path: eslintPiecePath }],
      [{ path: SHARED_CASES_PATH }],
    ]);
  });

  it("refuses a mechanical clause no piece runs as rule-set-invalid at the names map", () => {
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: NAMES_TEXT });

    const installDiscipline = readInstallDiscipline({
      fileText: createFileText({ exists, read }),
      path: PATH,
      installRoot: installRoot.value,
      discipline: classDiscipline.value,
    });

    expect(installDiscipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: NAMES_PATH,
        fault: {
          kind: "clause-without-piece",
          clause: { ruleSet: "hone", discipline: "CD-14", clause: "class-syntax" },
        },
      },
    });
  });

  it("refuses a mechanical clause with no cases", () => {
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValue("absent");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: NAMES_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: AUDIT_PIECE_TEXT });

    const discipline = readInstallDiscipline({
      fileText: createFileText({ exists, read }),
      path: PATH,
      installRoot: installRoot.value,
      discipline: classDiscipline.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: NAMES_PATH,
        fault: {
          kind: "clause-without-examples",
          clause: { ruleSet: "hone", discipline: "CD-14", clause: "class-syntax" },
        },
      },
    });
  });

  it("refuses cases that are not a clause's cases as rule-set-invalid at the cases file", () => {
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("present");
    const malformedCases = '{ "flag": [], "allow": [] }';
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: NAMES_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: AUDIT_PIECE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: malformedCases });

    const discipline = readInstallDiscipline({
      fileText: createFileText({ exists, read }),
      path: PATH,
      installRoot: installRoot.value,
      discipline: classDiscipline.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: SHARED_CASES_PATH,
        fault: {
          kind: "clause-cases-refused",
          faults: [
            {
              kind: "field-refused",
              path: ["flag"],
              refusal: { kind: "list-too-short", minimum: 1 },
            },
            {
              kind: "field-refused",
              path: ["allow"],
              refusal: { kind: "list-too-short", minimum: 1 },
            },
          ],
        },
      },
    });
  });

  it("refuses a piece that is not a piece file as file-malformed at the piece", () => {
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const malformedPiece = '{ "version": 1, "discipline": "CD-14", "mechanism": "walker" }';
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: NAMES_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: malformedPiece });

    const installDiscipline = readInstallDiscipline({
      fileText: createFileText({ exists, read }),
      path: PATH,
      installRoot: installRoot.value,
      discipline: classDiscipline.value,
    });

    expect(installDiscipline).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: AUDIT_PIECE_PATH,
        detail: {
          kind: "piece-declaration-refused",
          check: "authored-class-or-this#class-keyword",
          fields: [
            {
              kind: "field-refused",
              path: ["version"],
              refusal: { kind: "value-not-allowed", allowed: [2] },
            },
            { kind: "field-refused", path: ["anchor"], refusal: { kind: "missing" } },
            { kind: "field-refused", path: ["settings"], refusal: { kind: "missing" } },
            { kind: "field-refused", path: ["discipline"], refusal: { kind: "key-not-allowed" } },
            { kind: "field-refused", path: ["mechanism"], refusal: { kind: "key-not-allowed" } },
          ],
        },
      },
    });
  });

  it("carries the names map's refusal", () => {
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>();
    const read = vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
      outcome: "failed",
      error: {
        kind: "unreadable",
        path: NAMES_PATH,
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });

    const installDiscipline = readInstallDiscipline({
      fileText: createFileText({ exists, read }),
      path: PATH,
      installRoot: installRoot.value,
      discipline: classDiscipline.value,
    });

    expect(installDiscipline).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: NAMES_PATH,
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });
  });
});
