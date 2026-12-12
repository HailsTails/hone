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

const ESLINT_PIECE_PATH =
  "/install/src/infrastructure/engines/eslint/authored-class-or-this/class-keyword/piece.json";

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

const NAMES_WITHOUT_CLASS_SYNTAX_TEXT = `{
  "version": 1,
  "clauses": [{ "clause": "CD-15#loops", "sight": { "kind": "one-symptom", "symptom": "loop-keyword" }, "checks": ["loop-keyword#loop-statement"], "anchor": { "kind": "file" } }],
  "recordKinds": {}
}`;

const AUDIT_PIECE_TEXT =
  '{ "version": 2, "anchor": { "kind": "keyword", "keyword": "class" }, "settings": { "module": "class-syntax.ts" } }';

const ESLINT_PIECE_TEXT =
  '{ "version": 2, "anchor": { "kind": "keyword", "keyword": "class" }, "settings": { "rule": "no-class" } }';

const MALFORMED_PIECE_TEXT = '{ "version": 1, "discipline": "CD-14", "mechanism": "walker" }';

const CASES_TEXT = `{
  "flag": [{ "name": "a class", "fileName": "src/a.ts", "source": "class A {}\\n", "expectedLines": [1] }],
  "allow": [{ "name": "no class", "fileName": "src/b.ts", "source": "const b = 1;\\n", "expectedLines": [] }]
}`;

const MALFORMED_CASES_TEXT = '{ "flag": [], "allow": [] }';

const createFileText = (request: {
  readonly exists: FileTextPort["exists"];
  readonly read: FileTextPort["read"];
}): FileTextPort => ({
  exists: request.exists,
  read: request.read,
  write: vi.fn<FileTextPort["write"]>(),
});

const CLASS_SYNTAX_DISCIPLINE = {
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
            allow: [
              {
                name: "no class",
                fileName: "src/b.ts",
                source: "const b = 1;\n",
                expectedLines: [],
              },
            ],
          },
        },
        { kind: "judgement", id: "class-intent", enforcedBy: "review" },
      ],
    },
  },
};

describe("readInstallDiscipline", () => {
  it("holds nothing, probing no piece, when the names map names no clause of the discipline", () => {
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>();
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: NAMES_WITHOUT_CLASS_SYNTAX_TEXT });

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

    expect(discipline).toEqual(CLASS_SYNTAX_DISCIPLINE);
    expect(exists).not.toHaveBeenCalledWith({
      path: "/install/src/infrastructure/engines/oxlint/authored-class-or-this/class-keyword/piece.json",
    });
    expect(read.mock.calls).toEqual([
      [{ path: NAMES_PATH }],
      [{ path: AUDIT_PIECE_PATH }],
      [{ path: ESLINT_PIECE_PATH }],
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
        detail: "no piece runs CD-14#class-syntax",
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
        detail: "no piece that runs CD-14#class-syntax holds its examples",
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
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: NAMES_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: AUDIT_PIECE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: MALFORMED_CASES_TEXT });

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
        detail:
          "✖ a mechanical clause has no flag case\n  → at flag\n✖ a mechanical clause has no allow case\n  → at allow",
      },
    });
  });

  it("refuses a piece that is not a piece file as file-malformed at the piece", () => {
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: NAMES_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: MALFORMED_PIECE_TEXT });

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
        detail: expect.stringContaining("authored-class-or-this#class-keyword"),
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
      error: { kind: "unreadable", path: NAMES_PATH, detail: "EACCES" },
    });

    const installDiscipline = readInstallDiscipline({
      fileText: createFileText({ exists, read }),
      path: PATH,
      installRoot: installRoot.value,
      discipline: classDiscipline.value,
    });

    expect(installDiscipline).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: NAMES_PATH, detail: "EACCES" },
    });
  });
});
